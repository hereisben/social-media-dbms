const express = require("express");

const router = express.Router();

router.get("/", (req, res) => {
  res.json({ message: "Comments route is working" });
});

module.exports = router;
