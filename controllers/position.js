const Position = require("../models/positions");
const CV = require("../models/cv");
const Test = require("../models/test");

// HR Dashboard
exports.getHRDashboard = async (req, res, next) => {
  try {
    const positions = await Position.find({ hrId: req.hr._id });
    const totalPositions = positions.length;

    // Count CVs for this HR's positions only
    const positionIds = positions.map((p) => p._id);
    const totalCVs = await CV.countDocuments({
      positionId: { $in: positionIds },
    });

    const pendingCVs = await CV.countDocuments({
      positionId: { $in: positionIds },
      status: "pending",
    });

    // Check if each position has a test (ONE TEST POLICY)
    const positionsWithTestInfo = await Promise.all(
      positions.map(async (position) => {
        const test = await Test.findOne({ positionId: position._id });
        return {
          ...position.toObject(),
          hasTest: !!test,
        };
      })
    );

    res.render("hr-dashboard", {
      companyName: req.hr.companyName,
      totalPositions,
      totalCVs,
      pendingCVs,
      positions: positionsWithTestInfo,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log(error);
    res.status(500).render("error", { message: "Failed to load dashboard" });
  }
};

//create position
exports.getCreatePositionPage = (req, res, next) => {
  res.render("create-position", {
    companyName: req.hr.companyName,
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
  });
};

// Create new position (filtering will be done by OpenAI during CV upload)
exports.postCreatePosition = async (req, res, next) => {
  try {
    const {
      title,
      description,
      requirements,
      location,
      jobType,
      experienceRequired,
      applicationDeadline,
      autoApprovalThreshold,
      autoRejectionThreshold,
    } = req.body;

    // Validate thresholds
    const approvalThreshold = parseInt(autoApprovalThreshold) || 80;
    const rejectionThreshold = parseInt(autoRejectionThreshold) || 60;

    if (rejectionThreshold >= approvalThreshold) {
      return res.status(400).render("error", {
        message: "Rejection threshold must be lower than approval threshold",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    const position = new Position({
      hrId: req.hr._id,
      title,
      description,
      requirements,
      location,
      jobType,
      experienceRequired,
      applicationDeadline: new Date(applicationDeadline),
      filteringCriteria: {
        autoApprovalThreshold: approvalThreshold,
        autoRejectionThreshold: rejectionThreshold,
        // Skills and other criteria will be extracted by OpenAI during CV filtering
      },
    });

    await position.save();

    console.log(`✅ Position created: "${title}"`);
    console.log(`   Approval threshold: ${approvalThreshold}%`);
    console.log(`   Rejection threshold: ${rejectionThreshold}%`);

    res.redirect("/admin-dashboard");
  } catch (error) {
    console.log(error);
    res.status(500).render("error", { message: "Failed to create position" });
  }
};

// Delete position (and all its CVs) - unchanged
exports.deletePosition = async (req, res, next) => {
  try {
    const { positionId } = req.params;

    // SECURITY: Verify this HR owns this position
    const position = await Position.findOne({
      _id: positionId,
      hrId: req.hr._id,
    });

    if (!position) {
      return res.status(403).json({
        message: "Position not found or access denied",
      });
    }

    // Delete all CVs associated with this position
    await CV.deleteMany({ positionId: positionId });

    // Delete the position itself
    await Position.findByIdAndDelete(positionId);

    console.log("Position and associated CVs deleted successfully");
    res.json({ message: "Position deleted successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Failed to delete position" });
  }
};

