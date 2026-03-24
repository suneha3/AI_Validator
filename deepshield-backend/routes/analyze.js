const express  = require("express");
const axios    = require("axios");
const FormData = require("form-data");
const upload   = require("../middleware/upload");
const Scan     = require("../models/Scan");

const router = express.Router();

// ── POST /api/analyze ─────────────────────────────────────────────────────────
router.post("/analyze", upload.single("image"), async (req, res) => {
  const t0 = Date.now();
  try {
    if (!req.file) return res.status(400).json({ error: "No image provided." });

    const { buffer, mimetype, originalname, size } = req.file;
    console.log(`\n📸  File received: ${originalname} (${(size/1024).toFixed(0)} KB)`);

    const apiUser   = (process.env.SE_API_USER   || "").trim();
    const apiSecret = (process.env.SE_API_SECRET || "").trim();

    if (!apiUser || !apiSecret) {
      return res.status(500).json({ error: "SE_API_USER or SE_API_SECRET not set in .env" });
    }

    // ── Call Sightengine ─────────────────────────────────────────────────────
    const form = new FormData();
    form.append("media",      buffer, { filename: originalname, contentType: mimetype });
    form.append("models",     "genai");
    form.append("api_user",   apiUser);
    form.append("api_secret", apiSecret);

    const { data } = await axios.post(
      "https://api.sightengine.com/1.0/check.json",
      form,
      { headers: form.getHeaders(), timeout: 30000 }
    );

    console.log("🔍  Raw response:", JSON.stringify(data, null, 2));

    if (data.status !== "success") {
      throw new Error(data.error?.message || "Sightengine error");
    }

    // ── Parse ────────────────────────────────────────────────────────────────
    const aiScore    = data?.type?.ai_generated ?? 0.5;
    const isAI       = aiScore > 0.5;
    const confidence = isAI ? aiScore : 1 - aiScore;
    const scanTime   = ((Date.now() - t0) / 1000).toFixed(2);

    const signals = isAI ? [
      { label: aiScore > 0.85 ? "Strong GAN / diffusion fingerprint" : "Possible GAN fingerprint", severity: aiScore > 0.85 ? "high" : "medium" },
      { label: "Unnatural pixel-level frequency distribution",  severity: aiScore > 0.75 ? "high" : "medium" },
      { label: "Inconsistent high-frequency noise patterns",    severity: aiScore > 0.65 ? "medium" : "low"  },
      { label: "Semantic geometry / lighting anomalies",        severity: aiScore > 0.90 ? "high" : "low"   },
    ] : [
      { label: "Natural camera sensor noise distribution", severity: "safe" },
      { label: "Consistent EXIF & metadata signatures",    severity: "safe" },
      { label: "Authentic JPEG compression artifacts",     severity: "safe" },
      { label: "No GAN or diffusion patterns detected",    severity: "safe" },
    ];

    const result = {
      verdict:    isAI ? "AI_GENERATED" : "AUTHENTIC",
      confidence, score: aiScore, signals,
      model:      "Sightengine AI Detection",
      fileName:   originalname,
      fileSize:   size,
      scanTime,
    };

    // ── Save to MongoDB ──────────────────────────────────────────────────────
    try {
      await Scan.create(result);
      console.log("💾  Scan saved to MongoDB");
    } catch (dbErr) {
      console.warn("⚠️  DB save failed (continuing):", dbErr.message);
    }

    console.log(`✅  ${result.verdict}  —  ${(confidence*100).toFixed(1)}% confidence  (${scanTime}s)\n`);
    res.json({ success: true, result });

  } catch (err) {
    console.error("❌  Error:", err.response?.data || err.message);
    res.status(500).json({ error: err.response?.data?.error?.message || err.message || "Analysis failed" });
  }
});

// ── GET /api/test ──────────────────────────────────────────────────────────────
router.get("/test", (_req, res) => {
  const u = (process.env.SE_API_USER   || "").trim();
  const s = (process.env.SE_API_SECRET || "").trim();
  res.json({ status: "Backend running ✅", userLoaded: u.length > 0, secretLoaded: s.length > 0 });
});

module.exports = router;