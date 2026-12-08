import fs from "node:fs";
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import session from "express-session";
import MongoStore from "connect-mongo";
import { rateLimit } from "express-rate-limit";

const derive = promisify(scrypt);
const admin = JSON.parse(
  process.env.VISA_ADMIN_CONFIG ||
  fs.readFileSync(new URL("../.visa-admin.json", import.meta.url), "utf8")
);
const cookieName = "visa.sid";

export function installAuth(app) {
  app.use("/api", session({
    name: cookieName,
    secret: admin.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI, collectionName: "visa_sessions" }),
    cookie: { httpOnly: true, sameSite: "strict", maxAge: 8 * 60 * 60 * 1000 }
  }));

  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/api/session", (req, res) => {
    res.json({ signedIn: req.session.admin === true });
  });

  const limitLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again in 15 minutes." }
  });

  app.post("/api/login", limitLogin, async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      if (typeof username !== "string" || typeof password !== "string" || password.length > 4096) {
        return res.status(400).json({ error: "Enter your username and password." });
      }
      const candidate = await derive(password, admin.salt, 64);
      const valid = timingSafeEqual(candidate, Buffer.from(admin.hash, "hex"));
      if (!valid || username.trim() !== admin.username) {
        return res.status(401).json({ error: "Incorrect username or password." });
      }
      req.session.regenerate(err => {
        if (err) return next(err);
        req.session.admin = true;
        req.session.save(err => err ? next(err) : res.json({ signedIn: true }));
      });
    } catch (err) { next(err); }
  });

  app.post("/api/logout", (req, res, next) => {
    req.session.destroy(err => {
      if (err) return next(err);
      res.clearCookie(cookieName, { path: "/", httpOnly: true, sameSite: "strict" });
      res.sendStatus(204);
    });
  });

  app.use("/api/requests", (req, res, next) => {
    if (req.session.admin !== true) return res.status(401).json({ error: "Please log in." });
    next();
  });
}
