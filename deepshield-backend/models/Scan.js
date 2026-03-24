const mongoose = require("mongoose");

const signalSchema = new mongoose.Schema({
  label:    { type: String, required: true },
  severity: { type: String, enum: ["high","medium","low","safe"], required: true },
});

const scanSchema = new mongoose.Schema({
  fileName:   { type: String,  required: true },
  fileSize:   { type: Number,  required: true },
  verdict:    { type: String,  enum: ["AI_GENERATED","AUTHENTIC"], required: true },
  confidence: { type: Number,  required: true },
  score:      { type: Number,  required: true },
  scanTime:   { type: String,  required: true },
  model:      { type: String,  required: true },
  signals:    { type: [signalSchema], required: true },
}, { timestamps: true }); // adds createdAt + updatedAt automatically

module.exports = mongoose.model("Scan", scanSchema);