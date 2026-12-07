const router = require("express").Router();
const authMiddleware = require("../middleware/authMiddleware.cjs");
const {
  register,
  resendOtp,
  verifyOtp,
  login,
  googleAuth,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  me,
  logout,
} = require("../controllers/authController.cjs");
const {
  registerValidator,
  resendOtpValidator,
  verifyOtpValidator,
  loginValidator,
  forgotPasswordValidator,
  verifyResetOtpValidator,
  resetPasswordValidator,
} = require("../utils/validator.cjs");

router.post("/register", registerValidator, register);
router.post("/resend-otp", resendOtpValidator, resendOtp);
router.post("/verify-otp", verifyOtpValidator, verifyOtp);
router.post("/login", loginValidator, login);
router.post("/google", googleAuth);
router.post("/forgot-password", forgotPasswordValidator, forgotPassword);
router.post("/verify-reset-otp", verifyResetOtpValidator, verifyResetOtp);
router.post("/reset-password", resetPasswordValidator, resetPassword);
router.get("/me", authMiddleware, me);
router.post("/logout", logout);

module.exports = router;
