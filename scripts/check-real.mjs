import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TARGET_DIRS = ["src", "prisma"];
const IGNORE_DIRS = new Set(["node_modules", ".next", ".git", "migrations"]);
const ALLOWED_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);

const RULES = [
  { name: 'href="#"', regex: /href\s*=\s*["']#["']/g },
  { name: "empty onClick handler", regex: /onClick\s*=\s*\{\s*\(\s*\)\s*=>\s*\{\s*\}\s*\}/g },
  { name: "empty onSubmit handler", regex: /onSubmit\s*=\s*\{\s*\(\s*\)\s*=>\s*\{\s*\}\s*\}/g },
  { name: '"coming soon"', regex: /coming\s+soon/gi },
  { name: '"শীঘ্রই"', regex: /শীঘ্রই/g },
  { name: '"lorem"', regex: /\blorem\b/gi },
  { name: "TODO", regex: /\bTODO\b/g },
  { name: "FIXME", regex: /\bFIXME\b/g },
  { name: "mock", regex: /\bmock\b/gi },
  { name: "fake", regex: /\bfake\b/gi },
  { name: "dummy", regex: /\bdummy\b/gi },
  { name: "Math.random", regex: /\bMath\.random\b/g },
];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) {
        walk(full, files);
      }
    } else if (ALLOWED_EXT.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

const files = TARGET_DIRS.flatMap((d) => walk(path.join(ROOT, d)));
const violations = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of RULES) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(line)) {
        violations.push(`${rel}:${i + 1} [${rule.name}] ${line.trim()}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error("check:real FAILED:\n" + violations.join("\n"));
  process.exit(1);
}

console.log(`check:real PASSED (${files.length} files scanned)`);
