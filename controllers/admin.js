const ApprovedCandidate = require("../models/approvedCandidate");
const Position = require("../models/positions");
const CV = require("../models/cv");
const UserTest = require("../models/userTest");
const crypto = require("crypto");

// get cv for spec position - view cvs
exports.getPositionCVs = async (req, res, next) => {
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

    const cvs = await CV.find({ positionId: positionId }).sort({
      submittedAt: -1,
    });

    // Fetch interview status for each CV
    const cvsWithInterviewStatus = await Promise.all(
      cvs.map(async (cv) => {
        const cvObj = cv.toObject();

        // Find approved candidate record
        const approvedCandidate = await ApprovedCandidate.findOne({ cvId: cv._id });

        if (approvedCandidate) {
          // Find UserTest record to get interview status
          const userTest = await UserTest.findOne({
            approvedCandidateId: approvedCandidate._id
          }).sort({ startedAt: -1 }); // Get most recent if multiple

          if (userTest) {
            cvObj.interviewStatus = userTest.status; // scheduled, in_progress, completed, terminated
            cvObj.sessionId = userTest.sessionId;
            cvObj.interviewScore = userTest.overallScore;
          } else {
            cvObj.interviewStatus = 'not_started'; // Link generated but not started
            cvObj.sessionId = null;
          }
        } else {
          cvObj.interviewStatus = 'not_approved'; // CV not approved yet
          cvObj.sessionId = null;
        }

        return cvObj;
      })
    );

    const totalCVs = cvsWithInterviewStatus.length;
    const pendingCVs = cvsWithInterviewStatus.filter((cv) => cv.status === "pending").length;
    const approvedCVs = cvsWithInterviewStatus.filter((cv) => cv.status === "approved").length;
    const rejectedCVs = cvsWithInterviewStatus.filter((cv) => cv.status === "rejected").length;

    res.render("cv-management", {
      position: position,
      cvs: cvsWithInterviewStatus,
      totalCVs,
      pendingCVs,
      approvedCVs,
      rejectedCVs,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log(error);
    res.status(500).render("error", {
      message: "Failed to load CVs",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

//cv approval with interview link generation
exports.approveCV = async (req, res, next) => {
  try {
    const cvId = req.params.cvId;

    const cv = await CV.findById(cvId).populate("positionId");

    if (!cv) {
      return res.status(404).json({ message: "CV not found" });
    }
    if (cv.positionId.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).json({ message: "Access denied" });
    }

    // existing record
    const existingApproval = await ApprovedCandidate.findOne({ cvId: cvId });
    if (existingApproval) {
      const interviewLink = `${getBaseUrl(req)}/interview-signup/${
        existingApproval.interviewToken
      }`;
      return res.json({
        message: "Interview link already exists",
        interviewLink: interviewLink,
        candidateName: cv.candidateName,
        expiresAt: existingApproval.linkExpiration,
      });
    }
    // new record for pending
    if (cv.status !== "approved") {
      cv.status = "approved";
      await cv.save();
    }

    const interviewToken = crypto.randomBytes(32).toString("hex");
    const linkExpiration = new Date();
    linkExpiration.setDate(linkExpiration.getDate() + 7);

    const approvedCandidate = new ApprovedCandidate({
      cvId: cv._id,
      positionId: cv.positionId._id,
      hrId: req.hr._id,
      candidateName: cv.candidateName,
      candidateEmail: cv.candidateEmail,
      candidatePhone: cv.candidatePhone,
      interviewToken: interviewToken,
      linkExpiration: linkExpiration,
      status: "link_generated",
      linkGeneratedAt: new Date(),
    });
    await approvedCandidate.save();

    if (cv.status !== "approved") {
      await Position.findByIdAndUpdate(cv.positionId._id, {
        $inc: { approvedCandidates: 1 },
      });
    }

    const interviewLink = `${getBaseUrl(
      req
    )}/interview-signup/${interviewToken}`;

    console.log(`Interview link generated:`);
    console.log(`CV: ${cv.originalFileName}`);
    console.log(`Candidate: ${cv.candidateName}`);
    console.log(`Link: ${interviewLink}`);
    console.log(`Expires: ${linkExpiration.toLocaleDateString()}`);

    res.json({
      message: "Interview link generated successfully",
      interviewLink: interviewLink,
      candidateName: cv.candidateName,
      expiresAt: linkExpiration,
    });
  } catch (error) {
    console.log("Error generating interview link:", error);
    res.status(500).json({ message: "Failed to generate interview link" });
  }
};

// rejectCV function
exports.rejectCV = async (req, res, next) => {
  try {
    const { cvId } = req.params;
    const cv = await CV.findById(cvId).populate("positionId");

    if (!cv) {
      return res.status(404).json({ message: "CV not found" });
    }
    if (cv.positionId.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).json({ message: "Access denied" });
    }
    cv.status = "rejected";
    await cv.save();

    console.log("CV rejected successfully");
    res.json({ message: "CV rejected successfully" });
  } 
  catch (error) {
    console.log(error);
    res.status(500).json({ message: "Failed to reject CV" });
  }
};

// get approved candidates list for a position
exports.getApprovedCandidates = async (req, res, next) => {
  try {
    const positionId = req.params.positionId;

    // verifying hr owns this position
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

    // approved candidates for this position
    const approvedCandidates = await ApprovedCandidate.find({
      positionId: positionId,
    })
      .populate("cvId")
      .sort({ createdAt: -1 });

    // Add full interview link to approved candids
    const candidatesWithLinks = approvedCandidates.map((candidate) => ({
      ...candidate.toObject(),
      fullInterviewLink: `${getBaseUrl(req)}/interview-signup/${
        candidate.interviewToken
      }`,
    }));

    res.render("approved-candidates", {
      position: position,
      approvedCandidates: candidatesWithLinks,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log(error);
    res.status(500).render("error", {
      message: "Failed to load approved candidates",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// dashboard
exports.getHRDashboard = async (req, res, next) => {
  try {
    const positions = await Position.find({ hrId: req.hr._id });
    const totalPositions = positions.length;
    const positionIds = positions.map((p) => p._id);

    const totalCVs = await CV.countDocuments({
      positionId: { $in: positionIds },
    });

    const pendingCVs = await CV.countDocuments({
      positionId: { $in: positionIds },
      status: "pending",
    });

    res.render("hr-dashboard", {
      companyName: req.hr.companyName,
      totalPositions,
      totalCVs,
      pendingCVs,
      positions: positions,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log(error);
    res.status(500).render("error", { message: "Failed to load dashboard" });
  }
};

// Removed: getInterviewResults - HR uses view-cvs page to see all candidates and their interview status

// View detailed interview results for a specific candidate
exports.getInterviewDetail = async (req, res, next) => {
  try {
    const { sessionId } = req.params;

    // Find the interview with populated references
    const interview = await UserTest.findOne({ sessionId: sessionId })
      .populate('userId', 'name email')
      .populate('positionId', 'title')
      .populate('testId');

    if (!interview) {
      console.log(`❌ Interview not found for session: ${sessionId}`);
      return res.status(404).render("error", {
        message: "Interview not found",
        userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    console.log(`🔍 Interview found for session: ${sessionId}`);
    console.log(`   Position ID: ${interview.positionId?._id || interview.positionId}`);
    console.log(`   HR ID: ${req.hr._id}`);

    // Verify the position belongs to this HR
    const positionId = interview.positionId?._id || interview.positionId;
    const position = await Position.findOne({ _id: positionId, hrId: req.hr._id });

    if (!position) {
      console.log(`❌ Position verification failed`);
      console.log(`   Looking for position: ${positionId}`);
      console.log(`   With HR ID: ${req.hr._id}`);

      // Check if position exists at all
      const positionExists = await Position.findById(positionId);
      if (positionExists) {
        console.log(`   Position exists but belongs to HR: ${positionExists.hrId}`);
      } else {
        console.log(`   Position does not exist in database`);
      }

      return res.status(403).render("error", {
        message: "Access denied - This interview does not belong to your positions",
        userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    console.log(`📊 HR viewing detailed interview for session: ${sessionId}`);

    res.render('hr-interview-detail', {
      interview: interview,
      candidate: interview.userId,
      test: interview.testId,
      positionTitle: position.title,
      companyName: req.hr.companyName,
      HrIsAuthenticated: true,
      userIsAuthenticated: false,
      userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.error('Error loading interview detail:', error);
    res.status(500).render("error", {
      message: "Failed to load interview details",
      userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Download CV for a candidate
exports.downloadCV = async (req, res, next) => {
  try {
    const { email } = req.params;

    // Find the CV by candidate email
    const cv = await CV.findOne({ candidateEmail: email }).populate('positionId');

    if (!cv) {
      return res.status(404).render("error", {
        message: "CV not found for this candidate",
        userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Verify the position belongs to this HR
    if (cv.positionId.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).render("error", {
        message: "Access denied",
        userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    const path = require('path');
    const filePath = path.join(__dirname, '..', cv.filePath);

    console.log(`📥 HR downloading CV for ${cv.candidateName} (${email})`);

    // Send file for download
    res.download(filePath, cv.originalFileName, (err) => {
      if (err) {
        console.error('Error downloading CV:', err);
        res.status(500).render("error", {
          message: "Failed to download CV",
          userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }
    });
  } catch (error) {
    console.error('Error in downloadCV:', error);
    res.status(500).render("error", {
      message: "Failed to download CV",
      userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Send interview invitation emails to all approved candidates
exports.sendInterviewEmails = async (req, res, next) => {
  try {
    const positionId = req.params.positionId;
    const emailService = require('../services/emailService');

    // Verify HR owns this position
    const position = await Position.findOne({
      _id: positionId,
      hrId: req.hr._id,
    });

    if (!position) {
      return res.status(403).json({
        success: false,
        message: 'Position not found or access denied'
      });
    }

    // Find all approved CVs for this position
    const approvedCVs = await CV.find({
      positionId: positionId,
      status: 'approved'
    });

    if (approvedCVs.length === 0) {
      return res.json({
        success: true,
        message: 'No approved candidates found to email',
        count: 0
      });
    }

    console.log(`📧 Sending interview emails to ${approvedCVs.length} approved candidates for position: ${position.title}`);

    // Send emails to each approved candidate
    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const cv of approvedCVs) {
      try {
        // Find or create ApprovedCandidate record with interview link
        let approvedCandidate = await ApprovedCandidate.findOne({ cvId: cv._id });

        // If no approved candidate record, create one (generate interview link)
        if (!approvedCandidate) {
          const interviewToken = crypto.randomBytes(32).toString('hex');
          const linkExpiration = new Date();
          linkExpiration.setDate(linkExpiration.getDate() + 7);

          approvedCandidate = new ApprovedCandidate({
            cvId: cv._id,
            positionId: position._id,
            hrId: req.hr._id,
            candidateName: cv.candidateName,
            candidateEmail: cv.candidateEmail,
            candidatePhone: cv.candidatePhone,
            interviewToken: interviewToken,
            linkExpiration: linkExpiration,
            status: 'link_generated',
            linkGeneratedAt: new Date(),
          });

          await approvedCandidate.save();
          console.log(`✅ Created interview link for ${cv.candidateName}`);
        }

        // Generate interview link
        const interviewLink = `${getBaseUrl(req)}/interview-signup/${approvedCandidate.interviewToken}`;

        // Send email
        const emailResult = await emailService.sendInterviewInvitation({
          to: approvedCandidate.candidateEmail,
          candidateName: approvedCandidate.candidateName,
          interviewLink: interviewLink,
          positionTitle: position.title,
          companyName: req.hr.companyName,
          expirationDate: approvedCandidate.linkExpiration
        });

        if (emailResult.success) {
          successCount++;
          results.push({
            name: cv.candidateName,
            email: cv.candidateEmail,
            status: 'sent'
          });
        } else {
          failCount++;
          results.push({
            name: cv.candidateName,
            email: cv.candidateEmail,
            status: 'failed',
            error: emailResult.error
          });
        }

      } catch (error) {
        console.error(`❌ Error sending email to ${cv.candidateName}:`, error);
        failCount++;
        results.push({
          name: cv.candidateName,
          email: cv.candidateEmail,
          status: 'failed',
          error: error.message
        });
      }
    }

    console.log(`📊 Email sending complete: ${successCount} sent, ${failCount} failed`);

    res.json({
      success: true,
      message: `Successfully sent ${successCount} emails. ${failCount} failed.`,
      total: approvedCVs.length,
      successCount: successCount,
      failCount: failCount,
      results: results
    });

  } catch (error) {
    console.error('Error sending interview emails:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send interview emails',
      error: error.message
    });
  }
};

// results in adding localhost when hr copying interview links
function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}
