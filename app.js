require("dotenv").config(); // Load environment variables
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const User = require("./models/user");
const Hr = require("./models/hr");
const session = require("express-session");
const MongoDbStore = require("connect-mongodb-session")(session);
//const router = express.Router();

const app = express();

const store = new MongoDbStore({
  uri: "mongodb+srv://fyp:123@cluster0.ptfuvz2.mongodb.net/test?retryWrites=true&w=majority",
  collection: "sessions",
});

app.set("view engine", "ejs");
app.set("views", "views");

const adminRoutes = require("./routes/admin");
const authRoutes = require("./routes/auth");
const sharedRoutes = require("./routes/shared");
const candidRoutes = require("./routes/candidate");

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json()); // Parse JSON request bodies
app.use(express.static(path.join(__dirname, "public")));
app.use('/uploads', express.static(path.join(__dirname, "uploads"))); // Serve uploaded files (TTS audio, photos, etc.)

app.use(
  session({
    secret: "my secret",
    resave: false,
    saveUninitialized: false,
    store: store,
  })
);

app.use((req, res, next) => {
  if (req.session.user) {
    User.findById(req.session.user._id)
      .then((user) => {
        req.user = user;
        next();
      })
      .catch((err) => console.log(err));
  } else if (req.session.hr) {
    Hr.findById(req.session.hr._id)
      .then((hr) => {
        req.hr = hr;
        next();
      })
      .catch((err) => console.log(err));
  } else {
    return next();
  }
});

app.use((req, res, next) => {
  res.locals.userIsAuthenticated = req.session.isUserLoggedIn;
  res.locals.HrIsAuthenticated = req.session.isHrLoggedIn;
  next();
});

app.use(authRoutes);
app.use(adminRoutes);
app.use(candidRoutes);
app.use(sharedRoutes);

mongoose
  .connect(
    "mongodb+srv://fyp:123@cluster0.ptfuvz2.mongodb.net/test?retryWrites=true&w=majority&ssl=true&tlsAllowInvalidCertificates=true"
  )

  .then((result) => {
    console.log("connected to database");
    app.listen(3000);
  })
  .catch((err) => {
    console.log(err);
  });
