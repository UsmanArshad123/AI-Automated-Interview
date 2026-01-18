const path = require("path");
const express = require("express");
const adminController = require("../controllers/admin");
const positionController = require("../controllers/position");
const cvController = require("../controllers/cv");
const testController = require("../controllers/test"); // 🔥 NEW IMPORT
const router = express.Router();

const isHrAuth = (req, res, next) => {
  if (!req.session.isHrLoggedIn) {
    return res.redirect("/admin-login");
  }
  req.hr = req.session.hr;  // Set req.hr from session
  next();
};

// Position management routes
// Automatic redirect after HR login
router.get("/admin-dashboard", isHrAuth, positionController.getHRDashboard);

// Button: "Create New Position" | Page: hr-dashboard.ejs
router.get(
  "/create-position",
  isHrAuth,
  positionController.getCreatePositionPage
);

// Form submit | Page: create-position.ejs
router.post(
  "/create-position",
  isHrAuth,
  positionController.postCreatePosition
);

// Button: "Delete" (onclick) | Page: hr-dashboard.ejs
router.delete(
  "/delete-position/:positionId",
  isHrAuth,
  positionController.deletePosition
);




// _____________________________________________________________________________
// admin management routes
// Button: "View CVs" (onclick) | Page: hr-dashboard.ejs
router.get("/view-cvs/:positionId", isHrAuth, adminController.getPositionCVs);

// Button: "Get Link" (onclick) | Page: cv-management.ejs
router.post("/approve-cv/:cvId", isHrAuth, adminController.approveCV);

// Button: "Reject" (onclick) | Page: cv-management.ejs
router.post("/reject-cv/:cvId", isHrAuth, adminController.rejectCV);

// Approved candidates routes
// Button: "Approved Candidates" | Page: cv-management.ejs (or direct link)
router.get(
  "/approved-candidates/:positionId",
  isHrAuth,
  adminController.getApprovedCandidates
);

// Button: "Email All Approved Candidates" | Page: cv-management.ejs
router.post(
  "/send-interview-emails/:positionId",
  isHrAuth,
  adminController.sendInterviewEmails
);



// _____________________________________________________________________________
//  Test routes
// Button: "Manage Tests" (onclick) | Page: hr-dashboard.ejs
router.get(
  "/create-test/:positionId",
  isHrAuth,
  testController.getCreateTestPage
);
// Form submit | Page: view-tests.ejs
router.post(
  "/create-test/:positionId",
  isHrAuth,
  testController.postCreateTest
);
// Button: "Manage Tests" (onclick) | Page: hr-dashboard.ejs
router.get(
  "/view-tests/:positionId",
  isHrAuth,
  testController.getPositionTests
);
// Link: "Edit" | Page: view-tests.ejs
router.post("/edit-test/:testId", isHrAuth, testController.postEditTest);
// Button: "Delete" (onclick) | Page: view-tests.ejs
router.delete("/delete-test/:testId", isHrAuth, testController.deleteTest);




// _____________________________________________________________________________
// CV Upload routes
// Button: "Upload CVs" (onclick) | Page: hr-dashboard.ejs
// Link: "Upload More CVs" | Page: cv-management.ejs
router.get("/upload-cvs/:positionId", isHrAuth, cvController.getUploadPage);

// Form submit | Page: cv-upload.ejs
router.post("/upload-cvs/:positionId", isHrAuth, cvController.uploadCVs);

// _____________________________________________________________________________
// Interview Results Management routes

// View detailed interview for a specific candidate
router.get("/admin/interview-detail/:sessionId", isHrAuth, adminController.getInterviewDetail);

// Download CV for a candidate
router.get("/admin/download-cv/:email", isHrAuth, adminController.downloadCV);

module.exports = router;
