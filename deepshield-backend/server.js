const express  = require("express");
const cors     = require("cors");
const dotenv   = require("dotenv");
const mongoose = require("mongoose");
dotenv.config();

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Connect to MongoDB ────────────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("🍃  MongoDB connected"))
  .catch(err => console.error("❌  MongoDB error:", err.message));

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api", require("./routes/analyze"));
app.use("/api", require("./routes/history"));

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/", (_req, res) => res.json({ status: "DeepShield API running ✅" }));

app.listen(PORT, () => console.log(`🚀  Server  →  http://localhost:${PORT}\n`));