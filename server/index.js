import { installAuth } from "./auth.js";
﻿import express from "express";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT || 4000);
mongoose.set("bufferCommands", false);

const requiredText = { type: String, trim: true, required: true, maxlength: 200 };
const schema = new mongoose.Schema({
  company: requiredText,
  registration: requiredText,
  tin: requiredText,
  applicant: { type: String, trim: true, maxlength: 200, default: "" },
  submittedRequestId: { type: String, trim: true, maxlength: 100, default: "" },
  visaRequestId: { type: String, trim: true, maxlength: 100, default: "" },
  isDraft: { type: Boolean, default: false }
}, { timestamps: true });
const Request = mongoose.model("VisaRequest", schema);

app.use(express.json({ limit: "8kb" }));
installAuth(app);
app.get("/api/health", (_req, res) => {
  res.json({ database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" });
});

app.use("/api/requests", (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: "MongoDB is unavailable. Check the connection in your terminal." });
  }
  next();
});

app.get("/api/requests", async (_req, res) => {
  const records = await Request.find().sort({ createdAt: -1 }).lean();
  res.json(records);
});

app.post("/api/requests/draft", async (req, res) => {
  const data = {};
  for (const key of ["company", "registration", "tin"]) {
    const value = req.body?.[key];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 200) {
      return res.status(400).json({ error: "Enter company name, registration number and TIN." });
    }
    data[key] = value.trim();
  }
  const record = await Request.create({ ...data, applicant: "", isDraft: true });
  res.status(201).json(record);
});

app.patch("/api/requests/:id", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: "Invalid request ID." });
  }
  const changes = {};
  const limits = { applicant: 200, submittedRequestId: 100, visaRequestId: 100 };
  for (const [field, limit] of Object.entries(limits)) {
    if (!Object.hasOwn(req.body || {}, field)) continue;
    const value = req.body[field];
    if (typeof value !== "string" || value.trim().length > limit) {
      return res.status(400).json({ error: "Invalid value for " + field + "." });
    }
    changes[field] = value.trim();
  }
  if (!Object.keys(changes).length) {
    return res.status(400).json({ error: "No fields supplied." });
  }
  const record = await Request.findByIdAndUpdate(
    req.params.id,
    { $set: changes },
    { new: true, runValidators: true }
  );
  if (!record) return res.status(404).json({ error: "This request no longer exists." });
  res.json(record);
});

app.post("/api/requests", async (req, res) => {
  const fields = ["company", "registration", "tin", "applicant"];
  const data = {};
  for (const key of fields) {
    const value = req.body?.[key];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 200) {
      return res.status(400).json({ error: "Please complete all fields using up to 200 characters each." });
    }
    data[key] = value.trim();
  }
  const record = await Request.create(data);
  res.status(201).json(record);
});

app.delete("/api/requests/:id", async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ error: "Invalid request ID." });
  }
  await Request.deleteOne({ _id: id });
  res.sendStatus(204);
});

app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url))));
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? "Invalid request." : "Database request failed. Please try again." });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Open http://localhost:${port}`);
}).on("error", err => {
  console.error(err.code === "EADDRINUSE" ? `Port ${port} is busy. Change PORT in .env and run npm start.` : err.message);
  process.exit(1);
});

async function connect() {
  while (true) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
      console.log("MongoDB connected.");
      return;
    } catch {
      console.error("MongoDB unavailable. Check the local MongoDB service or Atlas URI and network access. Retrying in 10 seconds.");
      await new Promise(resolve => setTimeout(resolve, 10000));
    }
  }
}
connect();
