#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const bumpType = (process.argv[2] || "patch").toLowerCase();
const note = process.argv.slice(3).join(" ").trim() || "Maintenance update";

if (!["major", "minor", "patch"].includes(bumpType)) {
  console.error('Usage: node scripts/bump-version.mjs <major|minor|patch> "Summary note"');
  process.exit(1);
}

const pkgPath = path.join(root, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const [maj = 0, min = 0, pat = 0] = String(pkg.version || "0.0.0")
  .split(".")
  .map((n) => Number.parseInt(n, 10) || 0);

let nextVersion;
if (bumpType === "major") nextVersion = `${maj + 1}.0.0`;
else if (bumpType === "minor") nextVersion = `${maj}.${min + 1}.0`;
else nextVersion = `${maj}.${min}.${pat + 1}`;

// 1. Update package.json
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

// 2. Update src/services/backupService.js
const backupPath = path.join(root, "src/services/backupService.js");
const backupText = fs.readFileSync(backupPath, "utf8");
fs.writeFileSync(
  backupPath,
  backupText.replace(/export const APP_VERSION = "[^"]+";/, `export const APP_VERSION = "${nextVersion}";`),
  "utf8"
);

// 3. Update src/components/layout/Sidebar.jsx
const sidebarPath = path.join(root, "src/components/layout/Sidebar.jsx");
const sidebarText = fs.readFileSync(sidebarPath, "utf8");
fs.writeFileSync(
  sidebarPath,
  sidebarText.replace(/VELORA LOCAL · v[0-9]+\.[0-9]+\.[0-9]+/, `VELORA LOCAL · v${nextVersion}`),
  "utf8"
);

// 4. Prepend entry to CHANGELOG.md
const changelogPath = path.join(root, "CHANGELOG.md");
const today = new Date().toISOString().slice(0, 10);
const entry = `## v${nextVersion} (${today}) — ${bumpType.toUpperCase()}\n- ${note}\n\n`;
const header = "# Velora Changelog\n\n";

if (fs.existsSync(changelogPath)) {
  const existing = fs.readFileSync(changelogPath, "utf8");
  if (existing.startsWith(header)) {
    fs.writeFileSync(changelogPath, `${header}${entry}${existing.slice(header.length)}`, "utf8");
  } else {
    fs.writeFileSync(changelogPath, `${header}${entry}${existing}`, "utf8");
  }
} else {
  fs.writeFileSync(changelogPath, `${header}${entry}`, "utf8");
}

console.log(`Bumped Velora version: ${maj}.${min}.${pat} -> ${nextVersion} (${bumpType})`);
