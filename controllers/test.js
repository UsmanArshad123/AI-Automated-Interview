const Position = require("../models/positions");
const Test = require("../models/test");
const UserTest = require("../models/userTest");

// Show create test page
exports.getCreateTestPage = async (req, res, next) => {
  try {
    const positionId = req.params.positionId;

    // SECURITY: Verify this HR owns this position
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

    // Check if test already exists for this position (ONE TEST POLICY)
    const existingTest = await Test.findOne({ positionId: positionId });

    if (existingTest) {
      console.log(
        `⚠️ Test already exists for position "${position.title}". Redirecting to view page.`
      );
      return res.redirect(`/view-tests/${positionId}`);
    }

    console.log(
      `📝 HR ${req.hr.companyName} accessing test creation for position: ${position.title}`
    );

    res.render("create-test", {
      position: position,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log("❌ Error loading test creation page:", error);
    res.status(500).render("error", {
      message: "Failed to load test creation page",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Handle test creation form submission
exports.postCreateTest = async (req, res, next) => {
  ``;
  try {
    const positionId = req.params.positionId;

    // SECURITY: Verify this HR owns this position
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

    // Check if test already exists (ONE TEST POLICY)
    const existingTest = await Test.findOne({ positionId: positionId });

    if (existingTest) {
      console.log(
        `❌ Cannot create test - one already exists for position "${position.title}"`
      );
      return res.redirect(`/view-tests/${positionId}`);
    }

    const {
      title,
      description,
      questions,
    } = req.body;

    console.log(` Creating test for position: ${position.title}`);
    console.log(` Raw form data received:`, {
      title,
      questionsType: typeof questions,
      questionsLength: Array.isArray(questions)
        ? questions.length
        : "not array",
    });

    // Parse questions from form data
    const parsedQuestions = [];
    if (questions && Array.isArray(questions)) {
      questions.forEach((q, index) => {
        console.log(
          `   Question ${index + 1}:`,
          q.questionText ? q.questionText.substring(0, 50) + "..." : "No text"
        );

        if (q.questionText && q.questionText.trim()) {
          parsedQuestions.push({
            questionText: q.questionText.trim(),
            questionType: q.questionType || "technical",
          });
        }
      });
    }

    console.log(` Parsed ${parsedQuestions.length} valid questions`);

    if (parsedQuestions.length === 0) {
      console.log(" No valid questions found in form submission");
      return res.status(400).render("create-test", {
        position: position,
        companyName: req.hr.companyName,
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        error: "Please add at least one question to the test.",
      });
    }

    // Create the test
    const test = new Test({
      positionId: positionId,
      hrId: req.hr._id,
      title: title || `${position.title} Interview`,
      description:
        description ||
        `Spoken interview questions for ${position.title} position`,
      questions: parsedQuestions,
    });

    await test.save();

    console.log(` Test created successfully:`);
    console.log(` Title: "${test.title}"`);
    console.log(` Questions: ${parsedQuestions.length}`);

    // Redirect to view tests for this position
    res.redirect(`/view-tests/${positionId}`);
  } catch (error) {
    console.log(" Error creating test:", error);
    res.status(500).render("error", {
      message: "Failed to create test",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// View test for a position
exports.getPositionTests = async (req, res, next) => {
  try {
    const positionId = req.params.positionId;

    // SECURITY: Verify this HR owns this position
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

    // Get THE test for this position (only one allowed)
    const test = await Test.findOne({ positionId: positionId });

    if (!test) {
      console.log(`📝 No test exists for position: ${position.title}`);
      // Redirect to create test page
      return res.redirect(`/create-test/${positionId}`);
    }

    console.log(`📊 Loading test for position: ${position.title}`);
    console.log(`📝 Test: "${test.title}"`);

    // Get test statistics
    const totalAttempts = await UserTest.countDocuments({ testId: test._id });
    const completedAttempts = await UserTest.countDocuments({
      testId: test._id,
      status: "completed",
    });
    const inProgressAttempts = await UserTest.countDocuments({
      testId: test._id,
      status: "in_progress",
    });

    console.log(
      `   ${totalAttempts} total attempts, ${completedAttempts} completed, ${inProgressAttempts} in progress`
    );

    res.render("view-tests", {
      position: position,
      test: test,
      totalAttempts: totalAttempts,
      completedAttempts: completedAttempts,
      inProgressAttempts: inProgressAttempts,
      questionsCount: test.questions.length,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log("❌ Error loading test:", error);
    res.status(500).render("error", {
      message: "Failed to load test",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Show edit test page
exports.getEditTestPage = async (req, res, next) => {
  try {
    const testId = req.params.testId;

    // Find test and verify ownership
    const test = await Test.findById(testId).populate("positionId");

    if (!test) {
      return res.status(404).render("error", {
        message: "Test not found",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // SECURITY: Verify this HR owns this test
    if (test.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).render("error", {
        message: "Access denied",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    console.log(` HR editing test: "${test.title}"`);

    res.render("edit-test", {
      test: test,
      position: test.positionId,
      companyName: req.hr.companyName,
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  } catch (error) {
    console.log("❌ Error loading test edit page:", error);
    res.status(500).render("error", {
      message: "Failed to load test edit page",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Handle test editing
exports.postEditTest = async (req, res, next) => {
  try {
    const testId = req.params.testId;

    // Find test and verify ownership
    const test = await Test.findById(testId);

    if (!test) {
      return res.status(404).render("error", {
        message: "Test not found",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    // SECURITY: Verify this HR owns this test
    if (test.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).render("error", {
        message: "Access denied",
        userProfilePic:
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      });
    }

    const {
      title,
      description,
      questions,
    } = req.body;

    console.log(` Updating test: "${test.title}"`);

    // Parse questions from form data (same logic as create)
    const parsedQuestions = [];
    if (questions && Array.isArray(questions)) {
      questions.forEach((q) => {
        if (q.questionText && q.questionText.trim()) {
          parsedQuestions.push({
            questionText: q.questionText.trim(),
            questionType: q.questionType || "technical",
          });
        }
      });
    }

    // Update test
    test.title = title || test.title;
    test.description = description || test.description;
    test.questions = parsedQuestions;

    await test.save();

    console.log(
      `✅ Test updated: "${test.title}" with ${parsedQuestions.length} questions`
    );

    // Redirect back to view tests
    res.redirect(`/view-tests/${test.positionId}`);
  } catch (error) {
    console.log(" Error updating test:", error);
    res.status(500).render("error", {
      message: "Failed to update test",
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    });
  }
};

// Delete a test
exports.deleteTest = async (req, res, next) => {
  try {
    const testId = req.params.testId;

    // Find test and verify ownership
    const test = await Test.findById(testId);

    if (!test) {
      return res.status(404).json({ message: "Test not found" });
    }

    // SECURITY: Verify this HR owns this test
    if (test.hrId.toString() !== req.hr._id.toString()) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Check if test has been attempted
    const hasAttempts = await UserTest.countDocuments({ testId: testId });

    if (hasAttempts > 0) {
      console.log(
        `⚠️ Cannot delete test "${test.title}" - has ${hasAttempts} attempts`
      );
      return res.status(400).json({
        message: "Cannot delete test that has been attempted by candidates",
      });
    }

    // Delete the test
    await Test.findByIdAndDelete(testId);

    console.log(` Test deleted: "${test.title}"`);
    res.json({ message: "Test deleted successfully" });
  } catch (error) {
    console.log(" Error deleting test:", error);
    res.status(500).json({ message: "Failed to delete test" });
  }
};
