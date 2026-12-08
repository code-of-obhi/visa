const fs = require("node:fs");
const crypto = require("node:crypto");
const { username, password } = JSON.parse(fs.readFileSync(0, "utf8").trim());
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(password, salt, 64).toString("hex");
const sessionSecret = crypto.randomBytes(48).toString("hex");
fs.writeFileSync(".visa-admin.json", JSON.stringify({ username, salt, hash, sessionSecret }), { flag: "wx", mode: 0o600 });
