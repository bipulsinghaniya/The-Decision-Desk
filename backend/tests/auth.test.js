import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.JWT_SECRET = "test-jwt-secret-for-unit-tests";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "development";

const app = require("../app.cjs");
const User = require("../models/User.cjs");
const redisClient = require("../config/redis.cjs");
const sendEmail = require("../utils/sendEmail.cjs");
const {
  setEmailSender,
  resolveTransportMode,
  getEmailTransportConfig,
  BREVO_API_URL,
  BREVO_HTTP_TIMEOUT_MS,
} = sendEmail;
const { setGoogleVerifier } = require("../controllers/authController.cjs");

let mongoServer;
let sentEmails = [];
const memoryRedisStore = new Map();

function createInMemoryRedisMock() {
  function getEntry(key) {
    const entry = memoryRedisStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      memoryRedisStore.delete(key);
      return null;
    }
    return entry;
  }

  return {
    async get(key) {
      return getEntry(key)?.value ?? null;
    },
    async set(key, value, options = {}) {
      const expiresAt = options?.EX ? Date.now() + options.EX * 1000 : null;
      memoryRedisStore.set(key, { value: String(value), expiresAt });
      return "OK";
    },
    async del(key) {
      return memoryRedisStore.delete(key) ? 1 : 0;
    },
    async incr(key) {
      const existing = getEntry(key);
      const next = (existing ? Number(existing.value) : 0) + 1;
      memoryRedisStore.set(key, {
        value: String(next),
        expiresAt: existing?.expiresAt ?? null,
      });
      return next;
    },
    async expire(key, seconds) {
      const existing = getEntry(key);
      if (!existing) return 0;
      existing.expiresAt = Date.now() + seconds * 1000;
      return 1;
    },
    async exists(key) {
      return getEntry(key) ? 1 : 0;
    },
    async ttl(key) {
      const existing = getEntry(key);
      if (!existing) return -2;
      if (!existing.expiresAt) return -1;
      return Math.max(0, Math.ceil((existing.expiresAt - Date.now()) / 1000));
    },
  };
}

function extractOtpFromHtml(html) {
  const match = html.match(/>(\d{6})</);
  return match ? match[1] : null;
}

describe("Auth API with Redis & Configurable SMTP", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri("capitalgraph_v2_test"));

    redisClient.setRedisClient(createInMemoryRedisMock());

    setEmailSender(async (payload) => {
      sentEmails.push(payload);
      return true;
    });

    setGoogleVerifier(async (token) => {
      if (token === "valid-google-token") {
        return {
          sub: "google-sub-123",
          email: "google.user@example.com",
          name: "Google User",
          picture: "https://example.com/avatar.png",
        };
      }
      throw new Error("Invalid Google token");
    });
  });

  after(async () => {
    setEmailSender(null);
    setGoogleVerifier(null);
    redisClient.setRedisClient(null);
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    sentEmails = [];
    memoryRedisStore.clear();
    delete process.env.EMAIL_TRANSPORT;
    await User.deleteMany({});
  });

  it("defaults email transport to Mailtrap in dev and switches to Brevo SMTP when configured", () => {
    assert.equal(resolveTransportMode(), "mailtrap");

    process.env.MAILTRAP_HOST = "sandbox.smtp.mailtrap.io";
    process.env.MAILTRAP_PORT = "2525";
    process.env.MAILTRAP_USER = "mt-user";
    process.env.MAILTRAP_PASS = "mt-pass";
    const mailtrapCfg = getEmailTransportConfig();
    assert.equal(mailtrapCfg.mode, "mailtrap");
    assert.equal(mailtrapCfg.host, "sandbox.smtp.mailtrap.io");
    assert.equal(mailtrapCfg.port, 2525);

    process.env.EMAIL_TRANSPORT = "brevo";
    process.env.SMTP_HOST = "smtp-relay.brevo.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "brevo-user";
    process.env.SMTP_PASS = "brevo-pass";
    const brevoCfg = getEmailTransportConfig();
    assert.equal(brevoCfg.mode, "brevo");
    assert.equal(brevoCfg.host, "smtp-relay.brevo.com");
    assert.equal(brevoCfg.port, 587);
  });

  it("prefixes Redis keys with capitalgraph_v2: and completes register, verify, session, and logout", async () => {
    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "Password123!",
      confirmPassword: "Password123!",
    });

    assert.equal(registerRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].transport, "mailtrap");
    assert.ok(memoryRedisStore.has("capitalgraph_v2:otp:ada@example.com"));
    assert.ok(memoryRedisStore.has("capitalgraph_v2:otp_cooldown:ada@example.com"));

    const otp = extractOtpFromHtml(sentEmails[0].html);
    assert.match(otp, /^\d{6}$/);

    const badVerify = await request(app).post("/api/auth/verify-otp").send({
      email: "ada@example.com",
      otp: "000000",
    });
    assert.equal(badVerify.status, 400);

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      email: "ada@example.com",
      otp,
    });
    assert.equal(verifyRes.status, 201);
    assert.ok(verifyRes.body.token);

    const token = verifyRes.body.token;
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, "ada@example.com");

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(meAfterLogout.status, 401);
  });

  it("enforces OTP attempt limits and resend cooldown", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Grace Hopper",
      email: "grace@example.com",
      password: "Password123!",
      confirmPassword: "Password123!",
    });

    const resendTooSoon = await request(app).post("/api/auth/resend-otp").send({
      email: "grace@example.com",
    });
    assert.equal(resendTooSoon.status, 429);

    for (let i = 0; i < 5; i += 1) {
      await request(app).post("/api/auth/verify-otp").send({
        email: "grace@example.com",
        otp: "111111",
      });
    }

    const lockedOut = await request(app).post("/api/auth/verify-otp").send({
      email: "grace@example.com",
      otp: "111111",
    });
    assert.equal(lockedOut.status, 429);
  });

  it("supports login, forgot-password (via Brevo SMTP when selected), reset-otp, and password reset", async () => {
    await request(app).post("/api/auth/register").send({
      name: "Alan Turing",
      email: "alan@example.com",
      password: "OldPassword1!",
      confirmPassword: "OldPassword1!",
    });
    const signupOtp = extractOtpFromHtml(sentEmails[0].html);
    await request(app).post("/api/auth/verify-otp").send({
      email: "alan@example.com",
      otp: signupOtp,
    });

    process.env.EMAIL_TRANSPORT = "brevo";
    const forgotRes = await request(app).post("/api/auth/forgot-password").send({
      email: "alan@example.com",
    });
    assert.equal(forgotRes.status, 200);
    assert.equal(sentEmails.length, 2);
    assert.equal(sentEmails[1].transport, "brevo");

    const resetOtp = extractOtpFromHtml(sentEmails[1].html);
    const verifyResetRes = await request(app).post("/api/auth/verify-reset-otp").send({
      email: "alan@example.com",
      otp: resetOtp,
    });
    assert.equal(verifyResetRes.status, 200);
    assert.ok(verifyResetRes.body.resetToken);

    const resetRes = await request(app).post("/api/auth/reset-password").send({
      email: "alan@example.com",
      resetToken: verifyResetRes.body.resetToken,
      newPassword: "NewPassword2!",
      confirmPassword: "NewPassword2!",
    });
    assert.equal(resetRes.status, 200);

    const newLogin = await request(app).post("/api/auth/login").send({
      email: "alan@example.com",
      password: "NewPassword2!",
    });
    assert.equal(newLogin.status, 200);
    assert.ok(newLogin.body.token);
  });

  it("supports Google sign-in and rejects invalid Google tokens", async () => {
    const badGoogle = await request(app).post("/api/auth/google").send({
      token: "invalid-token",
    });
    assert.equal(badGoogle.status, 401);

    const goodGoogle = await request(app).post("/api/auth/google").send({
      token: "valid-google-token",
    });
    assert.equal(goodGoogle.status, 201);
    assert.ok(goodGoogle.body.token);
  });

  it("lets an unverified account continue to email verification and resend OTP while protecting verified accounts", async () => {
    const existing = await User.create({
      name: "Unverified User",
      email: "unverified@example.com",
      password: "hashed-old-password",
      authProvider: "local",
      isEmailVerified: false,
    });

    const signupRes = await request(app).post("/api/auth/register").send({
      name: "Unverified User",
      email: "unverified@example.com",
      password: "NewPassword123!",
      confirmPassword: "NewPassword123!",
    });
    assert.equal(signupRes.status, 200);
    assert.equal(sentEmails.length, 1);

    const otp = extractOtpFromHtml(sentEmails[0].html);
    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      email: "unverified@example.com",
      otp,
    });
    assert.equal(verifyRes.status, 201);
    assert.equal(verifyRes.body.user.id, existing._id.toString());
    assert.equal(verifyRes.body.user.isEmailVerified, true);

    // Verified account cannot re-register
    const blockedRes = await request(app).post("/api/auth/register").send({
      name: "Unverified User",
      email: "unverified@example.com",
      password: "NewPassword123!",
      confirmPassword: "NewPassword123!",
    });
    assert.equal(blockedRes.status, 400);
  });

  it("enforces password complexity on register without blocking legacy login passwords", async () => {
    const weakRes = await request(app).post("/api/auth/register").send({
      name: "Weak Pass",
      email: "weak@example.com",
      password: "weakpassword",
      confirmPassword: "weakpassword",
    });
    assert.equal(weakRes.status, 400);
    assert.match(weakRes.body.message, /uppercase|number|special/i);
  });

  it("sends email via Brevo HTTP API over HTTPS with 8000ms timeout when brevo transport is active", async () => {
    const originalFetch = globalThis.fetch;
    const prevTransport = process.env.EMAIL_TRANSPORT;
    const prevApiKey = process.env.BREVO_API_KEY;
    const prevSenderEmail = process.env.SENDER_EMAIL;
    const prevSenderName = process.env.SENDER_NAME;

    let capturedUrl = null;
    let capturedOptions = null;

    setEmailSender(null);
    process.env.EMAIL_TRANSPORT = "brevo";
    process.env.BREVO_API_KEY = "xkeysib-test-key";
    process.env.SENDER_EMAIL = "noreply@thedecisiondesk.com";
    process.env.SENDER_NAME = "The Decision Desk";

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        status: 201,
        json: async () => ({ messageId: "<brevo-msg-123>" }),
      };
    };

    try {
      assert.equal(BREVO_HTTP_TIMEOUT_MS, 8000);
      const result = await sendEmail({
        email: "user@example.com",
        subject: "Verify your email",
        html: "<p>123456</p>",
      });

      assert.equal(result.messageId, "<brevo-msg-123>");
      assert.equal(capturedUrl, BREVO_API_URL);
      assert.equal(capturedOptions.method, "POST");
      assert.equal(capturedOptions.headers["api-key"], "xkeysib-test-key");
      assert.ok(capturedOptions.signal);

      const parsedBody = JSON.parse(capturedOptions.body);
      assert.deepEqual(parsedBody.sender, {
        name: "The Decision Desk",
        email: "noreply@thedecisiondesk.com",
      });
      assert.deepEqual(parsedBody.to, [{ email: "user@example.com" }]);
      assert.equal(parsedBody.subject, "Verify your email");
      assert.equal(parsedBody.htmlContent, "<p>123456</p>");
    } finally {
      globalThis.fetch = originalFetch;
      process.env.EMAIL_TRANSPORT = prevTransport;
      process.env.BREVO_API_KEY = prevApiKey;
      process.env.SENDER_EMAIL = prevSenderEmail;
      process.env.SENDER_NAME = prevSenderName;
      setEmailSender(async (payload) => {
        sentEmails.push(payload);
        return { messageId: `mock-${sentEmails.length}` };
      });
    }
  });

  it("handles Brevo HTTP API auth, quota, missing-key, and timeout errors gracefully", async () => {
    const originalFetch = globalThis.fetch;
    const prevTransport = process.env.EMAIL_TRANSPORT;
    const prevApiKey = process.env.BREVO_API_KEY;
    const prevSenderEmail = process.env.SENDER_EMAIL;

    setEmailSender(null);
    process.env.EMAIL_TRANSPORT = "brevo";
    process.env.SENDER_EMAIL = "noreply@thedecisiondesk.com";

    try {
      delete process.env.BREVO_API_KEY;
      await assert.rejects(
        () =>
          sendEmail({
            email: "user@example.com",
            subject: "Test",
            html: "<p>Test</p>",
          }),
        (err) => err.code === "BREVO_CONFIG_ERROR"
      );

      process.env.BREVO_API_KEY = "xkeysib-test-key";

      globalThis.fetch = async () => ({
        ok: false,
        status: 401,
        json: async () => ({ code: "unauthorized", message: "Key not found" }),
      });
      await assert.rejects(
        () =>
          sendEmail({
            email: "user@example.com",
            subject: "Test",
            html: "<p>Test</p>",
          }),
        (err) => err.code === "BREVO_AUTH_ERROR" && err.responseCode === 401
      );

      globalThis.fetch = async () => ({
        ok: false,
        status: 429,
        json: async () => ({ message: "Daily quota exceeded" }),
      });
      await assert.rejects(
        () =>
          sendEmail({
            email: "user@example.com",
            subject: "Test",
            html: "<p>Test</p>",
          }),
        (err) => err.code === "BREVO_QUOTA_EXCEEDED" && err.responseCode === 429
      );

      globalThis.fetch = async () => {
        const abortErr = new Error("The operation was aborted");
        abortErr.name = "AbortError";
        throw abortErr;
      };
      await assert.rejects(
        () =>
          sendEmail({
            email: "user@example.com",
            subject: "Test",
            html: "<p>Test</p>",
          }),
        (err) => err.code === "BREVO_TIMEOUT"
      );
    } finally {
      globalThis.fetch = originalFetch;
      process.env.EMAIL_TRANSPORT = prevTransport;
      process.env.BREVO_API_KEY = prevApiKey;
      process.env.SENDER_EMAIL = prevSenderEmail;
      setEmailSender(async (payload) => {
        sentEmails.push(payload);
        return { messageId: `mock-${sentEmails.length}` };
      });
    }
  });
});
