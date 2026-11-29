#!/usr/bin/env node
// Upsert one morning-brief entry into entries.json (replace if the date already exists).
// Usage:
//   node add-entry.mjs --file path/to/entry.json
//   node add-entry.mjs path/to/entry.json
//   node add-entry.mjs --stdin < entry.json
//   node add-entry.mjs --deploy --file entry.json
// Entry shape: { "date": "YYYY-MM-DD", "label": "Weekday, Month D, YYYY", "parts": [{ "h": "Today", "items": ["..."] }] }

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENTRIES_PATH = join(HERE, 'entries.json');
const PUBLIC_ENTRIES = join(HERE, 'public/entries.json');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function die(msg, code = 1) {
  console.error(`add-entry: ${msg}`);
  process.exit(code);
}

function parseArgs(argv) {
  const out = { file: null, stdin: false, deploy: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--stdin') out.stdin = true;
    else if (a === '--deploy') out.deploy = true;
    else if (a === '--file' || a === '-f') {
      const v = argv[++i];
      if (!v) die('`--file` needs a path');
      out.file = v;
    } else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('-')) die(`unknown flag ${a}`);
    else rest.push(a);
  }
  if (!out.file && rest[0]) out.file = rest[0];
  return out;
}

function validateEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) die('entry must be a JSON object');
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  if (!DATE_RE.test(date)) die('entry.date must be YYYY-MM-DD');
  if (!label) die('entry.label is required');
  if (!Array.isArray(raw.parts) || raw.parts.length === 0) die('entry.parts must be a non-empty array');
  const parts = raw.parts.map((p, i) => {
    if (!p || typeof p !== 'object') die(`parts[${i}] must be an object`);
    const h = typeof p.h === 'string' ? p.h.trim() : '';
    if (!h) die(`parts[${i}].h is required`);
    if (!Array.isArray(p.items) || p.items.length === 0) die(`parts[${i}].items must be a non-empty array`);
    const items = p.items.map((it, j) => {
      if (typeof it !== 'string' || !it.trim()) die(`parts[${i}].items[${j}] must be a non-empty string`);
      return it.trim();
    });
    return { h, items };
  });
  return { date, label, parts };
}

function readStdin() {
  return new Promise((resolveP, reject) => {
    const chunks = [];
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => resolveP(chunks.join('')));
    process.stdin.on('error', reject);
  });
}

export function writeEntries(entries) {
  const body = JSON.stringify(entries, null, 2) + '\n';
  writeFileSync(ENTRIES_PATH, body);
  writeFileSync(PUBLIC_ENTRIES, body);
}

function loadEntries() {
  try {
    const data = JSON.parse(readFileSync(ENTRIES_PATH, 'utf8'));
    if (!Array.isArray(data)) die('entries.json is not an array');
    return data;
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    die(`could not read entries.json: ${err.message}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage:
  node add-entry.mjs --file entry.json
  node add-entry.mjs --stdin < entry.json
  node add-entry.mjs --deploy --file entry.json

Upserts by date (replaces an existing day). Writes entries.json and public/entries.json.`);
    return;
  }

  let rawText;
  if (args.stdin) {
    rawText = await readStdin();
  } else if (args.file) {
    const path = isAbsolute(args.file) ? args.file : resolve(process.cwd(), args.file);
    try {
      rawText = readFileSync(path, 'utf8');
    } catch (err) {
      die(`could not read ${path}: ${err.message}`);
    }
  } else {
    die('pass --file entry.json or --stdin');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    die('entry is not valid JSON');
  }
  const entry = validateEntry(parsed);
  const entries = loadEntries();
  const existing = entries.findIndex((e) => e && e.date === entry.date);
  if (existing >= 0) entries[existing] = entry;
  else entries.push(entry);
  entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  writeEntries(entries);
  const action = existing >= 0 ? 'replaced' : 'appended';
  const parts = entry.parts.length;
  const items = entry.parts.reduce((n, p) => n + p.items.length, 0);
  console.log(`add-entry: ${action} ${entry.date} (${entries.length} days, ${parts} sections, ${items} items)`);

  if (args.deploy) {
    const r = spawnSync(process.execPath, [join(HERE, 'deploy.mjs')], { stdio: 'inherit', cwd: HERE });
    process.exit(r.status ?? 1);
  }
}

const isDirect = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) main();
