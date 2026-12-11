#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const RUNTIME_ENTRIES = [
  "index.html",
  "src",
  "data",
  "vendor",
  "assets",
];

const IGNORED_NAMES = new Set([".DS_Store", "Thumbs.db"]);

let copiedFiles = 0;
let copiedBytes = 0;

function copyRecursive(srcPath, destPath) {
  const stat = fs.statSync(srcPath);
  if (stat.isDirectory()) {
    fs.mkdirSync(destPath, { recursive: true });
    for (const entry of fs.readdirSync(srcPath)) {
      if (IGNORED_NAMES.has(entry)) continue;
      copyRecursive(path.join(srcPath, entry), path.join(destPath, entry));
    }
    return;
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
  copiedFiles += 1;
  copiedBytes += stat.size;
}

function collectExactPaths(dir, baseDir = dir, result = new Set()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectExactPaths(full, baseDir, result);
    } else {
      result.add(path.relative(baseDir, full).split(path.sep).join("/"));
    }
  }
  return result;
}

function verifyHtmlAssets(distDir) {
  const indexHtmlPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error("Build verification failed: dist/index.html is missing.");
  }

  const exactFiles = collectExactPaths(distDir);
  const html = fs.readFileSync(indexHtmlPath, "utf8");
  const refRegex = /<(?:script|link|img)\b[^>]*(?:src|href)=["']([^"']+)["']/gi;
  const missing = [];

  for (const match of html.matchAll(refRegex)) {
    const rawRef = match[1].trim();
    if (
      !rawRef ||
      rawRef.startsWith("#") ||
      rawRef.startsWith("data:") ||
      rawRef.startsWith("http://") ||
      rawRef.startsWith("https://") ||
      rawRef.startsWith("//")
    ) {
      continue;
    }
    const cleanRef = rawRef.split(/[?#]/)[0].replace(/^\.\//, "");
    if (!exactFiles.has(cleanRef)) {
      missing.push(rawRef);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Build verification failed: missing referenced assets in dist/:\n  - ${missing.join("\n  - ")}`
    );
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const entry of RUNTIME_ENTRIES) {
  const srcPath = path.join(ROOT, entry);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Required runtime entry not found: ${entry}`);
  }
  copyRecursive(srcPath, path.join(DIST, entry));
}

fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
verifyHtmlAssets(DIST);

const sizeMb = (copiedBytes / (1024 * 1024)).toFixed(2);
console.log(`Built dist/ successfully (${copiedFiles} files, ${sizeMb} MB).`);
