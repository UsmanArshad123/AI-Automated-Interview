const Position = require("../models/positions");
const CV = require("../models/cv");
const upload = require("../config/multer");
const { extractTextFromCV } = require("../services/textExtraction");
const { filterCVWithAI } = require("../services/openaiService");
const path = require("path");
const fs = require("fs");
  
// Show CV upload page
exports.getUploadPage = async (req, res, next) => {
  try {
    const positionId = req.params.positionId;

    const position = await Position.findOne({
      _id: positionId,
      hrId: req.hr._id,
    });

    if (!position) {
      return res.status(403).render("error", {
        message: "Position not found or access denied",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    res.render("cv-upload", {
      position: position,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log(error);
    res.status(500).render("error", {
      message: "Failed to load upload page",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};
  
// Handle CV uploads with automatic filtering
exports.uploadCVs = async (req, res, next) => {
  upload.array("cvFiles", 50)(req, res, async function (err) {
    if (err) {
      console.log("Multer error:", err);
      return res.status(400).render("error", {
        message: err.message || "File upload failed",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    try {
      const positionId = req.params.positionId;
      const position = await Position.findOne({
        _id: positionId,
        hrId: req.hr._id,
      });

      if (!position) {
        return res.status(403).render("error", {
          message: "Position not found or access denied",
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).render("error", {
          message: "No files uploaded",
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }

      const uploadedCVs = [];
      const errors = [];

      console.log(`Starting CV processing for position: ${position.title}`);
      console.log(`Processing ${req.files.length} CV files...\n`);

      // process each uploaded file
      for (let index = 0; index < req.files.length; index++) {
        const file = req.files[index];
        const result = await processSingleCV(file, index, position);

        if (result.success) {
          uploadedCVs.push(result.cv);
        } else {
          errors.push(result.error);
        }
      }

      // Update position stats
      await Position.findByIdAndUpdate(positionId, {
        $inc: { totalCVs: uploadedCVs.length },
      });

      // Show summary and redirect
      showProcessingSummary(uploadedCVs, errors);

      if (uploadedCVs.length > 0) {
        res.redirect("/admin-dashboard");
      } else {
        res.status(500).render("error", {
          message: "Failed to upload any CVs",
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }
    } catch (error) {
      console.log(error);
      res.status(500).render("error", {
        message: "Upload failed",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }
  });
};
  
// Process a single CV file
async function processSingleCV(file, index, position) {
  try {
    console.log(`\n--- Processing file: ${file.originalname} ---`);

    // Extract text
    let extractedText = "";
    try {
      extractedText = await extractTextFromCV(file.path);
      console.log(`✅ Text extracted: ${extractedText.length} characters`);
    } catch (extractionError) {
      console.log(`⚠️ Text extraction failed:`, extractionError.message);
      extractedText = "Text extraction failed";
    }

    // Analyze and score CV (includes contact info extraction)
    const analysisResult = await analyzeAndScoreCV(extractedText, position);
    const cvStatus = determineCVStatus(analysisResult.score, position);

    // console log data
    console.log(`👤 Contact: ${analysisResult.contactInfo?.name || "Not found"}`);
    console.log(`📧 Email: ${analysisResult.contactInfo?.email || "Not found"}`);
    console.log(`📱 Phone: ${analysisResult.contactInfo?.phone || "Not found"}`);

    const cv = new CV({
      positionId: position._id,
      candidateName: analysisResult.contactInfo?.name || "Name not extracted",
      candidateEmail: analysisResult.contactInfo?.email || "email-not-found@example.com",
      candidatePhone: analysisResult.contactInfo?.phone || "Phone not extracted",
      filePath: file.path,
      originalFileName: file.originalname,
      extractedText: extractedText,
      parsedData: analysisResult.parsedData,
      filteringScore: analysisResult.score,
      filteringReason: analysisResult.reason,
      status: cvStatus,
    });

    await cv.save();
    console.log(`💾 CV saved successfully`);

    return { success: true, cv: cv };
  } catch (error) {
    console.log("❌ Error processing CV:", error);

    // Delete file if processing failed
    fs.unlink(file.path, (unlinkError) => {
      if (unlinkError) console.log("Error deleting file:", unlinkError);
    });

    return { success: false, error: `Failed to process ${file.originalname}` };
  }
}
  
// Analyze CV content and calculate score using OpenAI
async function analyzeAndScoreCV(extractedText, position) {
  if (extractedText && extractedText !== "Text extraction failed") {
    try {
      console.log(`CV text extracted (${extractedText.length} characters)`);
      console.log(`Calling OpenAI...`);

      // Call OpenAI service to analyze CV
      const aiResult = await filterCVWithAI(extractedText, position);

      // Return structured result
      return {
        score: aiResult.score,
        reason: aiResult.reasoning,
        parsedData: {
          skills: aiResult.matchedSkills || [],
          experience: aiResult.experienceYears ? `${aiResult.experienceYears} years` : "Not specified",
          education: aiResult.educationMatch ? "Matches requirements" : "May not match requirements",
          jobTitles: [],
        },
        contactInfo: aiResult.contactInfo,
      };

    } catch (error) {
      console.error("❌ OpenAI analysis failed:", error.message);

      return {
        score: 0,
        reason: `AI analysis failed: ${error.message}. Manual review required.`,
        parsedData: {
          skills: [],
          experience: "Analysis failed",
          education: "Analysis failed",
          jobTitles: [],
        },
        contactInfo: {
          name: "Analysis failed - check CV manually",
          email: "extraction-failed@example.com",
          phone: "Check CV manually",
        },
      };
    }
  }

  return {
    score: 0,
    reason: "Text extraction failed - manual review required",
    parsedData: {
      skills: [],
      experience: "Text extraction failed",
      education: "Text extraction failed",
      jobTitles: [],
    },
    contactInfo: {
      name: "Text extraction failed",
      email: "extraction-failed@example.com",
      phone: "Text extraction failed",
    },
  };
}
  
// Determine CV status based on score and position thresholds
function determineCVStatus(score, position) {
  const criteria = position.filteringCriteria || {
    autoApprovalThreshold: 80,
    autoRejectionThreshold: 60,
  };

  if (score >= criteria.autoApprovalThreshold) {
    console.log(`✅ AUTO-APPROVED (Score: ${score})`);
    return "approved";
  } else if (score >= criteria.autoRejectionThreshold) {
    console.log(`⏳ NEEDS REVIEW (Score: ${score})`);
    return "pending";
  } else {
    console.log(`❌ AUTO-REJECTED (Score: ${score})`);
    return "rejected";
  }
}
  
// Show processing summary
function showProcessingSummary(uploadedCVs, errors) {
  const autoApproved = uploadedCVs.filter(
    (cv) => cv.status === "approved"
  ).length;
  const needsReview = uploadedCVs.filter(
    (cv) => cv.status === "pending"
  ).length;
  const autoRejected = uploadedCVs.filter(
    (cv) => cv.status === "rejected"
  ).length;

  console.log(`\n🎯 ========== FILTERING SUMMARY ==========`);
  console.log(`📁 Total CVs processed: ${uploadedCVs.length}`);
  console.log(`✅ Auto-approved: ${autoApproved}`);
  console.log(`⏳ Needs manual review: ${needsReview}`);
  console.log(`❌ Auto-rejected: ${autoRejected}`);
  console.log(`⚠️ Processing errors: ${errors.length}`);
  console.log(`==========================================\n`);
}