const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  username: user.username,
  avatar: user.avatar,
  lastSeen: user.lastSeen,
});

exports.register = async (req, res) => {
  try {
    const { name, email, password, username } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 80 ||
        typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" || password.length < 6 || Buffer.byteLength(password) > 72 ||
        typeof username !== "string" || !/^[a-z0-9_]{3,24}$/.test(username.trim().toLowerCase())) {
      return res.status(400).json({ message: "Enter valid details. Username: 3–24 letters, numbers or underscores; password: at least 6 characters." });
    }
    const user = await User.create({
      name: name.trim(), email: email.trim().toLowerCase(), username: username.trim().toLowerCase(),
      password: await bcrypt.hash(password, 12),
    });
    res.status(201).json({ message: "User registered successfully", user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Email or username already taken" });
    console.error(error);
    res.status(500).json({ message: "Registration failed" });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    const token = jwt.sign({ userId: String(user._id) }, process.env.JWT_SECRET, { expiresIn: "1h", algorithm: "HS256" });
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Login failed" });
  }
};

exports.getMe = async (req, res) => {
  const user = await User.findById(req.user.userId);
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json(publicUser(user));
};
