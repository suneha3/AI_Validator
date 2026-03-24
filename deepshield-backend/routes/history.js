const express = require("express");
const Scan    = require("../models/Scan");
const router  = express.Router();

// GET /api/history — return last 50 scans, newest first
router.get("/history", async (_req, res) => {
  try {
    const scans = await Scan.find().sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, scans });
  } catch (err) {
    console.error("❌ History fetch error:", err.message);
    res.status(500).json({ error: "Failed to fetch history" });
  }
});

// DELETE /api/history/:id — delete a single scan
router.delete("/history/:id", async (req, res) => {
  try {
    await Scan.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Scan deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete scan" });
  }
});

module.exports = router;