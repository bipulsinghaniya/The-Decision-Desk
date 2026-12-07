const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const redisClient = require("../config/redis.cjs");
const User = require("../models/User.cjs");

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  return header.slice(7).trim() || null;
}

async function authMiddleware(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const tokenHash = hashToken(token);
    const blocked = await redisClient.exists(`token:${tokenHash}`);
    if (blocked) {
      return res.status(401).json({ message: "Session has expired. Please sign in again." });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id).select("-password");
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    req.user = user;
    req.token = token;
    next();
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }
}

module.exports = authMiddleware;
module.exports.hashToken = hashToken;
module.exports.extractBearerToken = extractBearerToken;
