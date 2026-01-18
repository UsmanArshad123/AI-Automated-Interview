const path = require("path");
const express = require("express");
const authController = require("../controllers/auth");
const router = express.Router();
const { check } = require("express-validator");
const User = require("../models/user");
const Hr = require("../models/hr");

// User Authentication
// Link: multiple pages | Page: login.ejs
router.get("/login", authController.userGetLogin);

// Form submit | Page: login.ejs
router.post(
  "/login",
  [
    check("email").isEmail().withMessage("Email no good").normalizeEmail(),
    check("password")
      .isLength({ min: 5 })
      .withMessage("Password no good")
      .trim(),
  ],
  authController.userPostLogin
);

// Link: "Sign Up" | Page: login.ejs
router.get("/signup", authController.userGetSignUp);

// Form submit | Page: signup.ejs
router.post(
  "/signup",
  [
    check("email")
      .isEmail()
      .withMessage("Email no good")
      .normalizeEmail()
      .custom((value, { req }) => {
        return User.findOne({ email: value }).then((userDoc) => {
          if (userDoc) {
            return Promise.reject("Email already in use");
          }
        });
      }),
    check("password")
      .isLength({ min: 5 })
      .withMessage("Password no good")
      .trim()
      .custom((value, { req }) => {
        if (value !== req.body.confirmPassword) {
          throw new Error("passwords do not match");
        }
        return true;
      }),
  ],
  authController.userPostSignUp
);

// Button: Logout | Page: navigation.ejs
router.post("/logout", authController.userPostLogout);

// HR Authentication
// Link: "Login as Admin" | Page: login.ejs
router.get("/admin-login", authController.hrGetLogin);

// Form submit | Page: hr-login.ejs
router.post(
  "/admin-login",
  [
    check("email").isEmail().withMessage("Email no good").normalizeEmail(),
    check("password")
      .isLength({ min: 5 })
      .withMessage("Password no good")
      .trim(),
  ],
  authController.hrPostLogin
);

// Link: "Sign Up" | Page: hr-login.ejs
router.get("/admin-signup", authController.hrGetSignup);

// Form submit | Page: hr-signup.ejs
router.post(
  "/admin-signup",
  [
    check("email")
      .isEmail()
      .withMessage("Email no good")
      .normalizeEmail()
      .custom((value, { req }) => {
        return Hr.findOne({ email: value }).then((userDoc) => {
          if (userDoc) {
            return Promise.reject("Email already in use");
          }
        });
      }),
    check("password")
      .isLength({ min: 5 })
      .withMessage("Password no good")
      .trim()
      .custom((value, { req }) => {
        if (value !== req.body.confirmPassword) {
          throw new Error("passwords do not match");
        }
        return true;
      }),
  ],
  authController.hrPostSignup
);

// Button: Logout | Page: navigation.ejs
router.post("/admin-logout", authController.hrPostLogout);
module.exports = router;
