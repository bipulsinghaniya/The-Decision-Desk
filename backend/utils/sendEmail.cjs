const nodemailer = require("nodemailer");

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const BREVO_HTTP_TIMEOUT_MS = 8000;
const SMTP_TIMEOUT_MS = 8000;

let customEmailSender = null;

/**
 * Allows tests to replace the email transport with an in-memory stub.
 */
function setEmailSender(senderFn) {
  customEmailSender = senderFn;
}

function resolveTransportMode() {
  const configured = (process.env.EMAIL_TRANSPORT || "").trim().toLowerCase();
  if (configured === "brevo" || configured === "smtp") {
    return "brevo";
  }
  if (configured === "mailtrap") {
    return "mailtrap";
  }
  return process.env.NODE_ENV === "production" ? "brevo" : "mailtrap";
}

function getEmailTransportConfig() {
  const mode = resolveTransportMode();

  if (mode === "brevo") {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    return {
      mode,
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    };
  }

  const host = process.env.MAILTRAP_HOST;
  const port = Number(process.env.MAILTRAP_PORT || 2525);
  const user = process.env.MAILTRAP_USER;
  const pass = process.env.MAILTRAP_PASS;

  return {
    mode,
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  };
}

function createTransporter() {
  const cfg = getEmailTransportConfig();

  if (!cfg.host || !cfg.port || !cfg.auth.user || !cfg.auth.pass) {
    const prefix = cfg.mode === "brevo" ? "SMTP_*" : "MAILTRAP_*";
    throw new Error(
      `Email transport '${cfg.mode}' is missing required ${prefix} configuration.`
    );
  }

  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.auth,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });
}

function sanitizeErrorMessage(message) {
  return message ? String(message).split(/\r?\n/)[0] : "Send failed";
}

async function sendViaBrevoHttp({
  email,
  subject,
  html,
  senderEmail,
  senderName,
  isDev,
}) {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    const missingErr = new Error(
      "BREVO_API_KEY must be configured for Brevo HTTP API delivery."
    );
    missingErr.code = "BREVO_CONFIG_ERROR";
    throw missingErr;
  }

  if (isDev) {
    console.log("[EMAIL 03] Sending via Brevo HTTP API (HTTPS 443)");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BREVO_HTTP_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email }],
        subject,
        htmlContent: html,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout = err?.name === "AbortError" || err?.name === "TimeoutError";
    const wrapped = new Error(
      isTimeout
        ? `Brevo HTTP API request timed out after ${BREVO_HTTP_TIMEOUT_MS}ms.`
        : `Brevo HTTP API network error: ${sanitizeErrorMessage(err?.message)}`
    );
    wrapped.code = isTimeout
      ? "BREVO_TIMEOUT"
      : err?.cause?.code || err?.code || "BREVO_NETWORK_ERROR";
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const providerCode = payload?.code ? String(payload.code) : null;
    const providerMsg = payload?.message
      ? sanitizeErrorMessage(payload.message)
      : null;

    let errCode = "BREVO_HTTP_ERROR";
    let errMsg = `Brevo API request failed (HTTP ${response.status})`;

    if (response.status === 401 || response.status === 403) {
      errCode = "BREVO_AUTH_ERROR";
      errMsg = `Brevo API authentication failed (HTTP ${response.status})`;
    } else if (
      response.status === 429 ||
      response.status === 402 ||
      (providerMsg && /quota|limit|credit/i.test(providerMsg))
    ) {
      errCode = "BREVO_QUOTA_EXCEEDED";
      errMsg = `Brevo API quota or rate limit exceeded (HTTP ${response.status})`;
    } else if (providerCode || providerMsg) {
      errMsg = `${errMsg}: ${providerCode || providerMsg}`;
    }

    const apiErr = new Error(errMsg);
    apiErr.code = errCode;
    apiErr.responseCode = response.status;
    throw apiErr;
  }

  const messageId = payload?.messageId || "n/a";
  if (isDev) {
    console.log("[EMAIL 06] Brevo HTTP API response status", {
      transport: "brevo-http",
      status: response.status,
      messageId,
    });
  } else {
    console.log(
      `[email] transport=brevo-http status=${response.status} messageId=${messageId}`
    );
  }

  return payload;
}

async function sendEmail({ email, subject, html }) {
  const isDev = process.env.NODE_ENV === "development";
  const mode = resolveTransportMode();

  if (isDev) {
    console.log("[EMAIL 01] Email service called", { subject });
    console.log("[EMAIL 02] Selected email transport", { transport: mode });
  }

  if (customEmailSender) {
    return customEmailSender({
      email,
      subject,
      html,
      transport: mode,
    });
  }

  const senderEmail = process.env.SENDER_EMAIL;
  const senderName = process.env.SENDER_NAME || "The Decision Desk";

  if (!senderEmail) {
    throw new Error("SENDER_EMAIL must be configured.");
  }

  try {
    if (mode === "brevo") {
      return await sendViaBrevoHttp({
        email,
        subject,
        html,
        senderEmail,
        senderName,
        isDev,
      });
    }

    const cfg = getEmailTransportConfig();
    if (isDev) {
      console.log("[EMAIL 03] SMTP host and port", { host: cfg.host || null, port: cfg.port || null });
    }

    const transporter = createTransporter();

    if (isDev) {
      const verified = await transporter.verify();
      console.log("[EMAIL 04] SMTP connection verification", { verified });
      console.log("[EMAIL 05] Sending verification email");
    }

    const info = await transporter.sendMail({
      from: `"${senderName}" <${senderEmail}>`,
      to: email,
      subject,
      html,
    });

    const acceptedCount = Array.isArray(info?.accepted) ? info.accepted.length : 0;
    const rejectedCount = Array.isArray(info?.rejected) ? info.rejected.length : 0;

    if (isDev) {
      console.log("[EMAIL 06] SMTP provider response status", {
        transport: mode,
        messageId: info?.messageId || "n/a",
        response: info?.response || null,
        acceptedCount,
        rejectedCount,
      });
    } else {
      console.log(
        `[email] transport=${mode} messageId=${info?.messageId || "n/a"} accepted=${acceptedCount} rejected=${rejectedCount}`
      );
    }

    if (rejectedCount > 0 || acceptedCount === 0) {
      throw new Error(`SMTP server did not accept recipient (${mode}).`);
    }

    return info;
  } catch (err) {
    const safeCode = err?.code || err?.responseCode || "EMAIL_ERROR";
    const safeMessage = sanitizeErrorMessage(err?.message);
    if (isDev) {
      console.error("[EMAIL ERROR] Sanitized email error code and message", {
        transport: mode,
        code: safeCode,
        responseCode: err?.responseCode ?? null,
        message: safeMessage,
      });
    } else {
      console.error(`[email] transport=${mode} failed code=${safeCode} message=${safeMessage}`);
    }
    throw err;
  }
}

module.exports = sendEmail;
module.exports.setEmailSender = setEmailSender;
module.exports.resolveTransportMode = resolveTransportMode;
module.exports.getEmailTransportConfig = getEmailTransportConfig;
module.exports.createTransporter = createTransporter;
module.exports.BREVO_API_URL = BREVO_API_URL;
module.exports.BREVO_HTTP_TIMEOUT_MS = BREVO_HTTP_TIMEOUT_MS;
