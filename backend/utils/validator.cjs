const { body, validationResult } = require("express-validator");

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map((err) => err.msg);
    return res.status(400).json({
      message: messages[0],
      errors: messages,
    });
  }
  next();
};

const emailField = body("email")
  .trim()
  .notEmpty()
  .withMessage("Email address is required")
  .isEmail()
  .withMessage("Please enter a valid email address")
  .normalizeEmail();

const otpField = body("otp")
  .trim()
  .matches(/^[0-9]{6}$/)
  .withMessage("Please enter a valid 6-digit code");

const passwordComplexityRules = (fieldName, label) =>
  body(fieldName)
    .isLength({ min: 8 })
    .withMessage(`${label} must be at least 8 characters`)
    .matches(/[A-Z]/)
    .withMessage(`${label} must include at least one uppercase letter`)
    .matches(/[0-9]/)
    .withMessage(`${label} must include at least one number`)
    .matches(/[^A-Za-z0-9]/)
    .withMessage(`${label} must include at least one special character`);

exports.registerValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 80 })
    .withMessage("Full name must be between 2 and 80 characters"),
  emailField,
  passwordComplexityRules("password", "Password"),
  body("confirmPassword")
    .optional()
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error("Passwords do not match");
      }
      return true;
    }),
  handleValidation,
];

exports.verifyOtpValidator = [emailField, otpField, handleValidation];

exports.resendOtpValidator = [emailField, handleValidation];

exports.loginValidator = [
  emailField,
  body("password").notEmpty().withMessage("Password is required"),
  handleValidation,
];

exports.forgotPasswordValidator = [emailField, handleValidation];

exports.verifyResetOtpValidator = [emailField, otpField, handleValidation];

exports.resetPasswordValidator = [
  emailField,
  body("resetToken").trim().notEmpty().withMessage("Reset token is required"),
  passwordComplexityRules("newPassword", "New password"),
  body("confirmPassword")
    .notEmpty()
    .withMessage("Please confirm your new password")
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error("Passwords do not match");
      }
      return true;
    }),
  handleValidation,
];
