const { validationResult } = require("express-validator");
const Hr = require("../models/hr");
const User = require("../models/user");
const bcrypt = require("bcryptjs");

//user authentication
exports.userGetLogin = (req, res, next) => {
  res.render("login", {
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    error: null,
  });
};

exports.userPostLogin = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.render("login", {
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      oldInput: { name: req.body.name, password: req.body.password },
      error: errors.array()[0].msg,
    });
  }
  let Email = req.body.email;
  let Password = req.body.password;

  User.findOne({ email: Email })
    .then((user) => {
      if (!user) {
        return res.status(422).render("login", {
          path: "/signup",
          error: "Email does not exist",
          oldInput: { name: req.body.name, password: req.body.password },
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }
      bcrypt.compare(Password, user.password).then((matched) => {
        if (matched) {
          req.session.isUserLoggedIn = true;
          req.session.isHrLoggedIn = false;
          req.session.user = user;
          return req.session.save((err) => {
            res.redirect("/");
          });
        }
        return res.status(422).render("login", {
          path: "/signup",
          error: "Invalid password",
          oldInput: { name: req.body.name, password: req.body.password },
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      });
    })
    .catch((err) => {
      console.log(err);
    });
};

exports.userPostLogout = (req, res, next) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
};

exports.userGetSignUp = (req, res, next) => {
  res.render("signup", {
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    error: null,
    oldInput: { name: "", password: "" },
  });
};

exports.userPostSignUp = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.render("signup", {
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      oldInput: { name: req.body.name, password: req.body.password },
      error: errors.array()[0].msg,
    });
  } else {
    let Email = req.body.email;
    let Name = req.body.name;
    let Password = req.body.password;
    console.log(Name + Email + Password);
    bcrypt
      .hash(Password, 12)
      .then((hashed) => {
        const user = new User({
          email: Email,
          name: Name,
          password: hashed,
        });
        return user.save();
      })
      .then((result) => {
        console.log("User added successfully");
        res.redirect("/login");
      })
      .catch((err) => {
        console.log(err);
      });
  }
};
//HR authentication
exports.hrGetLogin = (req, res, next) => {
  res.render("hr-login", {
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    error: null,
    oldInput: { email: "", password: "" },
  });
};

exports.hrPostLogin = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.render("hr-login", {
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      oldInput: { email: req.body.email, password: req.body.password },
      error: errors.array()[0].msg,
    });
  }
  let Email = req.body.email;
  let Password = req.body.password;

  Hr.findOne({ email: Email })
    .then((hr) => {
      if (!hr) {
        return res.status(422).render("hr-login", {
          path: "/signup",
          error: "Email does not exist",
          oldInput: { name: req.body.name, password: req.body.password },
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      }
      bcrypt.compare(Password, hr.password).then((matched) => {
        if (matched) {
          req.session.isUserLoggedIn = false;
          req.session.isHrLoggedIn = true;
          req.session.hr = hr;
          return req.session.save((err) => {
            res.redirect("/");
          });
        }
        return res.status(422).render("login", {
          path: "/signup",
          error: "Invalid password",
          oldInput: { name: req.body.name, password: req.body.password },
          userProfilePic:
            "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
        });
      });
    })
    .catch((err) => {
      console.log(err);
    });
};

exports.hrGetSignup = (req, res, next) => {
  res.render("hr-signup", {
    userProfilePic:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
    error: null,
    oldInput: { name: "", password: "", email: "" },
  });
};

exports.hrPostSignup = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.render("hr-signup", {
      userProfilePic:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s",
      oldInput: {
        name: req.body.name,
        password: req.body.password,
        email: req.body.email,
      },
      error: errors.array()[0].msg,
    });
  } else {
    let Email = req.body.email;
    let Name = req.body.name;
    let Password = req.body.password;
    console.log(Name + Email + Password);
    bcrypt
      .hash(Password, 12)
      .then((hashed) => {
        const hr = new Hr({
          email: Email,
          companyName: Name,
          password: hashed,
        });
        return hr.save();
      })
      .then((result) => {
        console.log("Hr added successfully");
        res.redirect("/admin-login");
      })
      .catch((err) => {
        console.log(err);
      });
  }
};

exports.hrPostLogout = (req, res, next) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
};
