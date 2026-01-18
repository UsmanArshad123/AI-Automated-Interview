const ApprovedCandidate = require("../models/approvedCandidate");
const User = require("../models/user");
const Position = require("../models/positions");
const UserTest = require("../models/userTest");
const bcrypt = require("bcryptjs");

//dashboard
exports.getTests = async (req, res, next) => {
  try {
    // Get all approved candidates linked to this user
    const userInterviews = await ApprovedCandidate.find({
      userId: req.user._id,
    })
      .populate("positionId")
      .sort({ createdAt: -1 });

    console.log(
      `Found ${userInterviews.length} interviews for user ${req.user.name}`
    );

    // Check if populate worked
    userInterviews.forEach((interview, index) => {
      console.log(`Interview ${index + 1}:`, {
        positionId: interview.positionId,
        hasPosition: !!interview.positionId,
        positionTitle: interview.positionId
          ? interview.positionId.title
          : "MISSING",
      });
    });

    // Separate interviews by status
    const currentDate = new Date();

    const pendingInterviews = userInterviews.filter((interview) => {
      return (
        interview.positionId && 
        interview.status === "user_registered" &&
        new Date(interview.linkExpiration) > currentDate
      );
    });

    const completedInterviews = userInterviews.filter((interview) => {
      return (
        interview.positionId && 
        interview.status === "test_completed"
      );
    });

    const expiredInterviews = userInterviews.filter((interview) => {
      return (
        interview.positionId && 
        new Date(interview.linkExpiration) <= currentDate &&
        interview.status !== "test_completed"
      );
    });

    console.log(` User ${req.user.name} interview summary:`);
    console.log(` Pending: ${pendingInterviews.length}`);
    console.log(` Completed: ${completedInterviews.length}`);
    console.log(` Expired: ${expiredInterviews.length}`);

    res.render("tests", {
      user: req.user,
      pendingInterviews: pendingInterviews,
      completedInterviews: completedInterviews,
      expiredInterviews: expiredInterviews,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log("Error loading tests:", error);
    res.status(500).render("error", {
      message: "Failed to load your interviews",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// 🔥 NEW: Interview signup functions
exports.getInterviewSignup = async (req, res, next) => {
  try {
    const { token } = req.params;

    // Find the approved candidate by token
    const approvedCandidate = await ApprovedCandidate.findOne({
      interviewToken: token,
    }).populate("positionId");

    if (!approvedCandidate) {
      return res.status(404).render("error", {
        message: "Invalid or expired interview link",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Check if link has expired
    if (new Date() > approvedCandidate.linkExpiration) {
      return res.status(410).render("error", {
        message:
          "This interview link has expired. Please contact the HR department.",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Check if candidate already has an account linked
    if (approvedCandidate.userId) {
      // Redirect to login instead
      return res.redirect(`/interview-login/${token}`);
    }

    res.render("interview-signup", {
      token: token,
      candidateName: approvedCandidate.candidateName,
      candidateEmail: approvedCandidate.candidateEmail,
      position: approvedCandidate.positionId,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      error: null,
      oldInput: {
        name: approvedCandidate.candidateName,
        email: approvedCandidate.candidateEmail,
        password: "",
      },
    });
  } catch (error) {
    console.log("Error loading interview signup:", error);
    res.status(500).render("error", {
      message: "Failed to load interview signup page",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

exports.postInterviewSignup = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { name, email, password, confirmPassword } = req.body;

    // Find the approved candidate by token
    const approvedCandidate = await ApprovedCandidate.findOne({
      interviewToken: token,
    }).populate("positionId");

    if (!approvedCandidate) {
      return res.status(404).render("error", {
        message: "Invalid or expired interview link",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Basic validation
    if (!name || !email || !password || !confirmPassword) {
      return res.render("interview-signup", {
        token: token,
        candidateName: approvedCandidate.candidateName,
        candidateEmail: approvedCandidate.candidateEmail,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "All fields are required",
        oldInput: { name, email, password: "" },
      });
    }

    if (password !== confirmPassword) {
      return res.render("interview-signup", {
        token: token,
        candidateName: approvedCandidate.candidateName,
        candidateEmail: approvedCandidate.candidateEmail,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "Passwords do not match",
        oldInput: { name, email, password: "" },
      });
    }

    if (password.length < 5) {
      return res.render("interview-signup", {
        token: token,
        candidateName: approvedCandidate.candidateName,
        candidateEmail: approvedCandidate.candidateEmail,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "Password must be at least 5 characters",
        oldInput: { name, email, password: "" },
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email });
    if (existingUser) {
      // Don't auto-login! Force them to use the login page with password verification
      return res.render("interview-signup", {
        token: token,
        candidateName: approvedCandidate.candidateName,
        candidateEmail: approvedCandidate.candidateEmail,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "⚠️ This email already has an account. Please use the 'Login here' link below to login with your password.",
        oldInput: { name, email, password: "" },
      });
    }

    // Create new user account
    const hashedPassword = await bcrypt.hash(password, 12);
    const user = new User({
      email: email,
      name: name,
      password: hashedPassword,
    });

    await user.save();

    // Link the new user to the approved candidate
    approvedCandidate.userId = user._id;
    approvedCandidate.status = "user_registered";
    approvedCandidate.userRegisteredAt = new Date();
    await approvedCandidate.save();

    // Log them in automatically
    req.session.isUserLoggedIn = true;
    req.session.isHrLoggedIn = false;
    req.session.user = user;

    req.session.save((err) => {
      console.log(`✅ New user created and linked to interview: ${email}`);
      res.redirect("/tests");
    });
  } catch (error) {
    console.log("Error processing interview signup:", error);
    res.status(500).render("error", {
      message: "Failed to create account",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

exports.getInterviewLogin = async (req, res, next) => {
  try {
    const { token } = req.params;

    // Find the approved candidate by token
    const approvedCandidate = await ApprovedCandidate.findOne({
      interviewToken: token,
    }).populate("positionId");

    if (!approvedCandidate) {
      return res.status(404).render("error", {
        message: "Invalid or expired interview link",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    res.render("interview-login", {
      token: token,
      position: approvedCandidate.positionId,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      error: null,
      oldInput: { email: "", password: "" },
    });
  } catch (error) {
    console.log("Error loading interview login:", error);
    res.status(500).render("error", {
      message: "Failed to load interview login page",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

exports.postInterviewLogin = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { email, password } = req.body;

    // Find the approved candidate by token
    const approvedCandidate = await ApprovedCandidate.findOne({
      interviewToken: token,
    }).populate("positionId");

    if (!approvedCandidate) {
      return res.status(404).render("error", {
        message: "Invalid or expired interview link",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Find user and verify password
    const user = await User.findOne({ email: email });
    if (!user) {
      return res.render("interview-login", {
        token: token,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "Email does not exist",
        oldInput: { email, password: "" },
      });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.render("interview-login", {
        token: token,
        position: approvedCandidate.positionId,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "Invalid password",
        oldInput: { email, password: "" },
      });
    }

    // Link user to approved candidate if not already linked
    if (!approvedCandidate.userId) {
      approvedCandidate.userId = user._id;
      approvedCandidate.status = "user_registered";
      approvedCandidate.userRegisteredAt = new Date();
      await approvedCandidate.save();
    }

    // Log them in
    req.session.isUserLoggedIn = true;
    req.session.isHrLoggedIn = false;
    req.session.user = user;

    req.session.save((err) => {
      console.log(`✅ User logged in via interview link: ${email}`);
      res.redirect("/tests");
    });
  } catch (error) {
    console.log("Error processing interview login:", error);
    res.status(500).render("error", {
      message: "Failed to login",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// View interview results 
exports.getInterviewResults = async (req, res, next) => {
  try {
    const { approvedCandidateId } = req.body;

    // Find the approved candidate record
    const approvedCandidate = await ApprovedCandidate.findById(
      approvedCandidateId
    ).populate("positionId");

    if (!approvedCandidate) {
      return res.status(404).render("error", {
        message: "Interview record not found",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    if (approvedCandidate.userId.toString() !== req.user._id.toString()) {
      return res.status(403).render("error", {
        message: "You do not have permission to view this interview",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // Find the UserTest (completed interview session)
    const userTest = await UserTest.findOne({
      userId: req.user._id,
      approvedCandidateId: approvedCandidateId,
      status: { $in: ["completed", "terminated"] },
    })
      .populate("testId")
      .populate("positionId");

    if (!userTest) {
      return res.status(404).render("error", {
        message: "Interview results not found. The interview may not be completed yet.",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    console.log(`Loading results for user ${req.user.name}, session ${userTest.sessionId}`);

    // Render the results page
    res.render("interview-results", {
      user: req.user,
      userTest: userTest,
      positionTitle: approvedCandidate.positionId.title,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.error("Error loading interview results:", error);
    res.status(500).render("error", {
      message: "Failed to load interview results",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};
