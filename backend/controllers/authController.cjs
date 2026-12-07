const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");

const User = require("../models/User.cjs");
const redisClient = require("../config/redis.cjs");
const sendEmail = require("../utils/sendEmail.cjs");
const { hashToken, extractBearerToken } = require("../middleware/authMiddleware.cjs");

const OTP_TTL_SEC = 10 * 60;
const RESET_TOKEN_TTL_SEC = 15 * 60;
const VERIFY_RESEND_COOLDOWN_SEC = 30;
const RESET_RESEND_COOLDOWN_SEC = 60;
const MAX_OTP_ATTEMPTS = 5;
const MAX_RESENDS = 5;

let customGoogleVerifier = null;

function setGoogleVerifier(verifierFn) {
  customGoogleVerifier = verifierFn;
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function safeCompareHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function signAuthToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar || null,
    authProvider: user.authProvider,
    isEmailVerified: Boolean(user.isEmailVerified),
  };
}

async function verifyGoogleIdToken(idToken) {
  if (customGoogleVerifier) {
    return customGoogleVerifier(idToken);
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId,
  });
  return ticket.getPayload();
}

async function sendVerificationOtpEmail(email, otp) {
  await sendEmail({
    email,
    subject: "The Decision Desk — Verify your email address",
    html: `
      <div style="font-family:sans-serif; max-width:420px; margin:auto; padding:24px;">
        <h2>Verify your email for The Decision Desk</h2>
        <p>Welcome to The Decision Desk. Enter this six-digit code to complete your account setup:</p>
        <p style="font-size:28px; font-weight:700; letter-spacing:6px; text-align:center;">${otp}</p>
        <p>This code expires in 10 minutes.</p>
      </div>
    `,
  });
}

async function sendPasswordResetOtpEmail(email, otp) {
  await sendEmail({
    email,
    subject: "The Decision Desk — Password reset code",
    html: `
      <div style="font-family:sans-serif; max-width:420px; margin:auto; padding:24px;">
        <h2>The Decision Desk — Password reset</h2>
        <p>Use this six-digit code to reset your The Decision Desk password:</p>
        <p style="font-size:28px; font-weight:700; letter-spacing:6px; text-align:center;">${otp}</p>
        <p>This code expires in 10 minutes. If you did not request a reset, you can ignore this email.</p>
      </div>
    `,
  });
}

exports.register = async (req, res) => {
  const isDev = process.env.NODE_ENV === "development";
  let currentStep = "request_received";

  try {
    if (isDev) console.log("[BACKEND 01] Registration request received");
    const { name, email, password } = req.body;
    if (isDev) console.log("[BACKEND 02] Request validation passed");

    currentStep = "existing_user_check";
    if (isDev) console.log("[BACKEND 03] Checking existing user");
    const existingUser = await User.findOne({ email });
    if (isDev) {
      console.log("[BACKEND 04] Existing user check completed", {
        found: Boolean(existingUser),
        verified: Boolean(existingUser?.isEmailVerified),
      });
    }
    if (existingUser && (existingUser.isEmailVerified || existingUser.authProvider === "google")) {
      return res.status(400).json({ message: "Email is already registered" });
    }

    currentStep = "cooldown_check";
    const cooldown = await redisClient.get(`otp_cooldown:${email}`);
    if (cooldown) {
      const waitSec = Math.max(1, await redisClient.ttl(`otp_cooldown:${email}`));
      return res.status(429).json({
        message: `Please wait ${waitSec} seconds before requesting another code.`,
      });
    }

    currentStep = "password_hashing";
    const passwordHash = await bcrypt.hash(password, 10);
    if (isDev) console.log("[BACKEND 05] Password hashing completed");
    if (isDev) {
      console.log("[BACKEND 06] User saved to MongoDB (deferred until OTP verification in this flow)");
    }

    currentStep = "otp_generation";
    const otp = generateOtp();
    if (isDev) console.log("[BACKEND 07] OTP generation completed");

    currentStep = "otp_storage";
    await redisClient.set(
      `otp:${email}`,
      JSON.stringify({
        name: name.trim(),
        email,
        passwordHash,
        otpHash: sha256(otp),
      }),
      { EX: OTP_TTL_SEC }
    );
    await redisClient.del(`otp_attempts:${email}`);
    await redisClient.del(`otp_resends:${email}`);
    if (isDev) console.log("[BACKEND 08] OTP stored successfully");

    currentStep = "email_delivery";
    if (isDev) console.log("[BACKEND 09] Starting email delivery");
    await sendVerificationOtpEmail(email, otp);
    if (isDev) console.log("[BACKEND 10] Email accepted by SMTP provider");

    await redisClient.set(`otp_cooldown:${email}`, "1", { EX: VERIFY_RESEND_COOLDOWN_SEC });

    if (isDev) console.log("[BACKEND 11] Registration response sent", { status: 200 });
    return res.status(200).json({
      message: "Verification code sent to your email.",
      email,
      resendAfterSeconds: VERIFY_RESEND_COOLDOWN_SEC,
    });
  } catch (err) {
    if (isDev) {
      console.error("[BACKEND ERROR] Sanitized error name, code, message and failed step", {
        name: err?.name || "Error",
        code: err?.code || err?.responseCode || null,
        message: err?.message ? String(err.message).split(/\r?\n/)[0] : "Unknown error",
        failedStep: currentStep,
      });
    } else {
      console.error("Register error:", err.message);
    }
    return res.status(500).json({ message: "Registration failed. Please try again." });
  }
};

exports.resendOtp = async (req, res) => {
  try {
    const { email } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser && (existingUser.isEmailVerified || existingUser.authProvider === "google")) {
      return res.status(400).json({ message: "Email is already registered. Please sign in." });
    }

    const rawChallenge = await redisClient.get(`otp:${email}`);
    if (!rawChallenge && !existingUser) {
      return res.status(400).json({
        message: "No pending verification found. Please sign up again.",
      });
    }

    const cooldown = await redisClient.get(`otp_cooldown:${email}`);
    if (cooldown) {
      const waitSec = Math.max(1, await redisClient.ttl(`otp_cooldown:${email}`));
      return res.status(429).json({
        message: `Please wait ${waitSec} seconds before requesting a new code.`,
      });
    }

    const resendCount = await redisClient.incr(`otp_resends:${email}`);
    if (resendCount === 1) {
      await redisClient.expire(`otp_resends:${email}`, OTP_TTL_SEC);
    }
    if (resendCount > MAX_RESENDS) {
      return res.status(429).json({
        message: "Maximum resend limit reached. Please sign up again later.",
      });
    }

    const parsed = rawChallenge
      ? JSON.parse(rawChallenge)
      : {
          name: existingUser.name,
          email: existingUser.email,
          passwordHash: existingUser.password,
        };

    const otp = generateOtp();
    parsed.otpHash = sha256(otp);

    await redisClient.set(`otp:${email}`, JSON.stringify(parsed), { EX: OTP_TTL_SEC });
    await redisClient.del(`otp_attempts:${email}`);

    await sendVerificationOtpEmail(email, otp);
    await redisClient.set(`otp_cooldown:${email}`, "1", { EX: VERIFY_RESEND_COOLDOWN_SEC });

    return res.status(200).json({
      message: "A new verification code has been sent.",
      email,
      resendAfterSeconds: VERIFY_RESEND_COOLDOWN_SEC,
    });
  } catch (err) {
    console.error("Resend OTP error:", err.message);
    return res.status(500).json({ message: "Could not resend verification code." });
  }
};

exports.verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const rawChallenge = await redisClient.get(`otp:${email}`);
    if (!rawChallenge) {
      return res.status(400).json({ message: "Verification code expired or not found." });
    }

    const attemptsKey = `otp_attempts:${email}`;
    const attempts = await redisClient.incr(attemptsKey);
    if (attempts === 1) {
      await redisClient.expire(attemptsKey, OTP_TTL_SEC);
    }
    if (attempts > MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        message: "Too many failed attempts. Please request a new verification code.",
      });
    }

    const parsed = JSON.parse(rawChallenge);
    const isMatch = safeCompareHex(parsed.otpHash, sha256(otp));
    if (!isMatch) {
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
      return res.status(400).json({
        message:
          remaining > 0
            ? `Invalid verification code. ${remaining} attempt(s) remaining.`
            : "Too many failed attempts. Please request a new verification code.",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser && (existingUser.isEmailVerified || existingUser.authProvider === "google")) {
      await redisClient.del(`otp:${email}`);
      await redisClient.del(attemptsKey);
      return res.status(400).json({ message: "Email is already registered. Please sign in." });
    }

    let user;
    if (existingUser) {
      existingUser.name = parsed.name || existingUser.name;
      if (parsed.passwordHash) {
        existingUser.password = parsed.passwordHash;
      }
      existingUser.isEmailVerified = true;
      user = await existingUser.save();
    } else {
      user = await User.create({
        name: parsed.name,
        email: parsed.email,
        password: parsed.passwordHash,
        authProvider: "local",
        isEmailVerified: true,
      });
    }

    await redisClient.del(`otp:${email}`);
    await redisClient.del(attemptsKey);
    await redisClient.del(`otp_resends:${email}`);
    await redisClient.del(`otp_cooldown:${email}`);

    const token = signAuthToken(user);
    return res.status(201).json({
      message: "Email verified and account created.",
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    console.error("Verify OTP error:", err.message);
    return res.status(500).json({ message: "Verification failed." });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    if (!user.password) {
      return res.status(400).json({
        message: "This account uses Google sign-in. Please continue with Google.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    const token = signAuthToken(user);
    return res.status(200).json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    console.error("Login error:", err.message);
    return res.status(500).json({ message: "Login failed." });
  }
};

exports.googleAuth = async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: "Google token is required" });
    }

    const payload = await verifyGoogleIdToken(token);
    const { sub: googleId, email: rawEmail, name, picture: avatar } = payload || {};

    if (!rawEmail || !googleId) {
      return res.status(401).json({ message: "Invalid Google token" });
    }

    const email = rawEmail.toLowerCase().trim();
    let user = await User.findOne({ email });
    let statusCode = 200;

    if (user) {
      if (!user.googleId) {
        user.googleId = googleId;
      }
      if (!user.avatar && avatar) {
        user.avatar = avatar;
      }
      if (!user.isEmailVerified) {
        user.isEmailVerified = true;
      }
      await user.save();
    } else {
      user = await User.create({
        name: name || email.split("@")[0],
        email,
        googleId,
        avatar: avatar || null,
        authProvider: "google",
        isEmailVerified: true,
      });
      statusCode = 201;
    }

    const jwtToken = signAuthToken(user);
    return res.status(statusCode).json({
      token: jwtToken,
      user: serializeUser(user),
    });
  } catch (err) {
    console.error("Google auth error:", err.message);
    return res.status(401).json({ message: "Invalid Google token" });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(200).json({
        message: "If that email is registered, we have sent a password reset code.",
        resendAfterSeconds: RESET_RESEND_COOLDOWN_SEC,
      });
    }

    if (user.authProvider === "google" && !user.password) {
      return res.status(400).json({
        message: "This account was created with Google. Please sign in with Google.",
      });
    }

    const cooldownKey = `reset_cooldown:${email}`;
    const cooldown = await redisClient.get(cooldownKey);
    if (cooldown) {
      const waitSec = Math.max(1, await redisClient.ttl(cooldownKey));
      return res.status(429).json({
        message: `Please wait ${waitSec} seconds before requesting again.`,
      });
    }

    const otp = generateOtp();
    await redisClient.set(`password-reset-otp:${email}`, sha256(otp), { EX: OTP_TTL_SEC });
    await redisClient.del(`reset_attempts:${email}`);
    await redisClient.del(`password-reset-token:${email}`);

    await sendPasswordResetOtpEmail(email, otp);
    await redisClient.set(cooldownKey, "1", { EX: RESET_RESEND_COOLDOWN_SEC });

    return res.status(200).json({
      message: "If that email is registered, we have sent a password reset code.",
      resendAfterSeconds: RESET_RESEND_COOLDOWN_SEC,
    });
  } catch (err) {
    console.error("Forgot password error:", err.message);
    return res.status(500).json({ message: "Could not process password reset request." });
  }
};

exports.verifyResetOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const attemptsKey = `reset_attempts:${email}`;
    const attempts = await redisClient.incr(attemptsKey);
    if (attempts === 1) {
      await redisClient.expire(attemptsKey, OTP_TTL_SEC);
    }
    if (attempts > MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        message: "Too many failed attempts. Please request a new reset code.",
      });
    }

    const storedHashedOtp = await redisClient.get(`password-reset-otp:${email}`);
    if (!storedHashedOtp) {
      return res.status(400).json({ message: "Reset code expired or not found." });
    }

    if (!safeCompareHex(storedHashedOtp, sha256(otp))) {
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
      return res.status(400).json({
        message:
          remaining > 0
            ? `Invalid reset code. ${remaining} attempt(s) remaining.`
            : "Too many failed attempts. Please request a new reset code.",
      });
    }

    await redisClient.del(`password-reset-otp:${email}`);
    await redisClient.del(attemptsKey);

    const resetToken = crypto.randomBytes(32).toString("hex");
    await redisClient.set(`password-reset-token:${email}`, sha256(resetToken), {
      EX: RESET_TOKEN_TTL_SEC,
    });

    return res.status(200).json({
      message: "Code verified. You can now choose a new password.",
      resetToken,
    });
  } catch (err) {
    console.error("Verify reset OTP error:", err.message);
    return res.status(500).json({ message: "Could not verify reset code." });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { email, resetToken, newPassword } = req.body;

    const storedHashedToken = await redisClient.get(`password-reset-token:${email}`);
    if (!storedHashedToken) {
      return res.status(400).json({ message: "Invalid or expired reset token." });
    }

    if (!safeCompareHex(storedHashedToken, sha256(resetToken))) {
      return res.status(400).json({ message: "Invalid reset token." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found." });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    await redisClient.del(`password-reset-token:${email}`);
    await redisClient.del(`reset_cooldown:${email}`);

    return res.status(200).json({
      message: "Password reset successful. You can now sign in.",
    });
  } catch (err) {
    console.error("Reset password error:", err.message);
    return res.status(500).json({ message: "Could not reset password." });
  }
};

exports.me = async (req, res) => {
  return res.status(200).json({
    user: serializeUser(req.user),
  });
};

exports.logout = async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (token) {
      const decoded = jwt.decode(token);
      const nowSec = Math.floor(Date.now() / 1000);
      const ttlSec = decoded?.exp ? Math.max(1, decoded.exp - nowSec) : 24 * 60 * 60;

      await redisClient.set(`token:${hashToken(token)}`, "1", { EX: ttlSec });
    }

    return res.status(200).json({ message: "Signed out successfully." });
  } catch (err) {
    console.error("Logout error:", err.message);
    return res.status(500).json({ message: "Could not sign out." });
  }
};

exports.setGoogleVerifier = setGoogleVerifier;
