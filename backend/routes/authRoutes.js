const router = require("express").Router();
const { register, login, getMe } = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const loginRateLimiter = require("../middleware/loginRateLimiter");

router.post("/register", register);
router.post("/login", loginRateLimiter, login);
router.get("/me", authMiddleware, getMe);

module.exports = router;
