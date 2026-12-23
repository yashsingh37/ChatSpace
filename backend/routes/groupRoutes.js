const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { createGroup } = require("../controllers/groupController");

router.post("/", auth, createGroup);

module.exports = router;
