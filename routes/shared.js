const path = require("path");
const express = require("express");
const sharedController = require("../controllers/shared");
const router = express.Router();

// Public pages
// Link: Logo/home link | Page: navigation.ejs, multiple pages
router.get("/", sharedController.getEx);

// Link: "About Us" | Page: footer links, navigation
router.get("/about-us", sharedController.getAbout);

// Link: "Get Started" button | Page: home.ejs
// Role-based redirect: HR → dashboard, Candidate → tests, Guest → login
router.get("/get-started", sharedController.getStarted);

module.exports = router;
