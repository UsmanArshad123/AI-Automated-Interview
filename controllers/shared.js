exports.getEx = (req, res, next) => {
  res.render("home", {
    imageUrl:
      "https://ik.imagekit.io/pof43hjrds/download.png?updatedAt=1750605822208",
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
  });
};

exports.getAbout = (req, res, next) => {
  res.render("aboutus", {
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
  });
};

// GET /get-started - Role-based redirect for "Get Started" button
exports.getStarted = (req, res, next) => {
  // Check if HR is logged in
  if (req.session.isHrLoggedIn && req.session.hr) {
    console.log('✅ HR logged in - redirecting to admin dashboard');
    return res.redirect('/admin-dashboard');
  }

  // Check if candidate/user is logged in
  if (req.session.isUserLoggedIn && req.session.user) {
    console.log('✅ Candidate logged in - redirecting to tests');
    return res.redirect('/tests');
  }

  // No one logged in - redirect to login page
  console.log('⚠️ No user logged in - redirecting to login');
  return res.redirect('/login');
};