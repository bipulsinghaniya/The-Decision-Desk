const nodemailer = require("nodemailer");

let customEmailSender = null;

/**
 * Allows tests to replace the SMTP transport with an in-memory stub.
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
  });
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

  const cfg = getEmailTransportConfig();
  if (isDev) {
    console.log("[EMAIL 03] SMTP host and port", { host: cfg.host || null, port: cfg.port || null });
  }

  const transporter = createTransporter();

  try {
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
    const safeCode = err?.code || err?.responseCode || "SMTP_ERROR";
    const safeMessage = err?.message ? String(err.message).split(/\r?\n/)[0] : "Send failed";
    if (isDev) {
      console.error("[EMAIL ERROR] Sanitized SMTP error code and message", {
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
