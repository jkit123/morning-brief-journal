#!/usr/bin/env node
// Sync public/entries.json, commit, and push to GitHub so GitHub Pages updates.
// Never prints tokens. Daily use does not create a repository.
// First-time repo setup is done separately (see README).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeEntries } from './add-entry.mjs';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENTRIES_PATH = join(HERE, 'entries.json');
const OWNER = 'jkit123';
const REPO = 'morning-brief-journal';
const BRANCH = 'main';
const REMOTE = `https://github.com/${OWNER}/${REPO}.git`;
const LIVE_URL = `https://${OWNER}.github.io/${REPO}`;

function die(msg, code = 1) {
  console.error(`deploy: ${msg}`);
  process.exit(code);
}

function scrub(s) {
  return String(s)
    .replace(/(token|auth|secret|authorization|password|Bearer)["\s:=]+[^\s,"}]+/gi, '$1=REDACTED')
    .replace(/https:\/\/x-access-token:[^@]+@/gi, 'https://x-access-token:REDACTED@')
    .replace(/https:\/\/[^@\s]+@github\.com/gi, 'https://REDACTED@github.com')
    .replace(/Bearer\s+\S+/gi, 'Bearer REDACTED');
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd || HERE,
    encoding: 'utf8',
    env: opts.env || process.env,
    input: opts.input,
  });
  return {
    status: r.status ?? 1,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    raw: `${r.stdout || ''}${r.stderr || ''}`,
  };
}

function loadEntries() {
  try {
    const data = JSON.parse(readFileSync(ENTRIES_PATH, 'utf8'));
    if (!Array.isArray(data)) die('entries.json is not an array');
    return data;
  } catch (err) {
    die(`could not read entries.json: ${err.message}`);
  }
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function parseEntries(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.entries)) return data.entries;
  return null;
}

async function verify(url) {
  const checks = [
    { path: '/', expect: 200, contains: 'Morning Brief Journal' },
    { path: '/manifest.webmanifest', expect: 200, contains: 'Morning Brief' },
    { path: '/apple-touch-icon.png', expect: 200 },
    { path: '/entries.json', expect: 200 },
  ];
  const results = [];
  for (const c of checks) {
    const res = await fetch(url + c.path, { redirect: 'follow', cache: 'no-store' });
    const okStatus = res.status === c.expect;
    let okBody = true;
    let count = 0;
    let last = '';
    const ctype = res.headers.get('content-type') || '';
    if (c.contains && (ctype.includes('text') || ctype.includes('json') || ctype.includes('manifest'))) {
      const body = await res.text();
      okBody = body.includes(c.contains);
      results.push({ path: c.path, status: res.status, ok: okStatus && okBody });
      continue;
    }
    if (c.path.endsWith('entries.json')) {
      const data = parseJson(await res.text());
      const list = parseEntries(data);
      okBody = Array.isArray(list) && list.length > 0;
      count = list ? list.length : 0;
      last = list?.[list.length - 1]?.date || '';
    }
    results.push({ path: c.path, status: res.status, ok: okStatus && okBody, count, last });
  }
  return results;
}

async function verifyWithRetries(url, attempts = 12, delayMs = 10000) {
  let last = [];
  for (let i = 1; i <= attempts; i++) {
    try {
      last = await verify(url);
      if (last.every((r) => r.ok)) return last;
    } catch (err) {
      last = [{ path: '/', status: 0, ok: false, error: err.message }];
    }
    if (i < attempts) {
      console.log(`deploy: Pages not ready yet (try ${i}/${attempts}), waiting…`);
      await new Promise((res) => setTimeout(res, delayMs));
    }
  }
  return last;
}

function git(args, opts = {}) {
  return run('git', args, opts);
}

function ensureGitConfig() {
  const name = git(['config', '--get', 'user.name']);
  const email = git(['config', '--get', 'user.email']);
  if (name.status !== 0 || !name.stdout.trim()) {
    git(['config', 'user.name', 'James Kittley']);
  }
  if (email.status !== 0 || !email.stdout.trim()) {
    git(['config', 'user.email', 'jkit123@users.noreply.github.com']);
  }
}

function ensureGitRepo() {
  if (!existsSync(join(HERE, '.git'))) {
    const init = git(['init', '-b', BRANCH]);
    if (init.status !== 0) die('git init failed: ' + scrub(init.raw));
  }
  ensureGitConfig();
  const rem = git(['remote', 'get-url', 'origin']);
  if (rem.status !== 0) {
    const add = git(['remote', 'add', 'origin', REMOTE]);
    if (add.status !== 0) die('git remote add failed: ' + scrub(add.raw));
  }
}

function tokenFromEnv() {
  const t = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  return typeof t === 'string' && t.length > 8 ? t : '';
}

function ghAuthed() {
  const r = run('gh', ['auth', 'status']);
  return r.status === 0;
}

function canPush() {
  return ghAuthed() || !!tokenFromEnv();
}

function pushMain() {
  if (ghAuthed()) {
    run('gh', ['auth', 'setup-git']);
    const p = git(['push', '-u', 'origin', `HEAD:${BRANCH}`]);
    if (p.status !== 0) die('git push failed:\n' + scrub(p.raw).slice(-2000));
    return;
  }
  const token = tokenFromEnv();
  if (!token) {
    die(
      'GitHub is not authenticated on this box. Sign in once with `gh auth login` ' +
      'or set GH_TOKEN in the environment, then rerun. (Do not paste a token in chat.)',
    );
  }
  const ask = join(tmpdir(), `mbj-askpass-${process.pid}`);
  writeFileSync(ask, '#!/bin/sh\nprintf %s "$MBJ_GIT_TOKEN"\n', { mode: 0o700 });
  const env = {
    ...process.env,
    MBJ_GIT_TOKEN: token,
    GIT_ASKPASS: ask,
    GIT_TERMINAL_PROMPT: '0',
  };
  try {
    const p = git(
      ['-c', 'credential.https://github.com.username=x-access-token', 'push', '-u', 'origin', `HEAD:${BRANCH}`],
      { env },
    );
    if (p.status !== 0) die('git push failed:\n' + scrub(p.raw).slice(-2000));
  } finally {
    try { writeFileSync(ask, ''); } catch { /* ignore */ }
  }
}

async function main() {
  const entries = loadEntries();
  writeEntries(entries);
  console.log(`deploy: synced ${entries.length} entries (${entries[0]?.date || '?'} … ${entries[entries.length - 1]?.date || '?'})`);

  ensureGitRepo();

  git(['add', '-A']);
  const staged = git(['diff', '--cached', '--quiet']);
  if (staged.status === 0) {
    console.log('deploy: no file changes to commit');
  } else {
    const last = entries[entries.length - 1]?.date || 'update';
    const msg = `Update morning brief (${last}, ${entries.length} days)`;
    const c = git(['commit', '-m', msg]);
    if (c.status !== 0) die('git commit failed:\n' + scrub(c.raw).slice(-1500));
    console.log(`deploy: committed "${msg}"`);
  }

  if (!canPush() && !process.argv.includes('--no-push')) {
    die(
      'GitHub is not authenticated on this box, so the commit was not pushed. ' +
      'Sign in once with `gh auth login` or set GH_TOKEN in the environment, then rerun. ' +
      '(Do not paste a token in chat.)',
    );
  }

  if (!process.argv.includes('--no-push')) {
    console.log(`deploy: pushing to ${OWNER}/${REPO} (${BRANCH})…`);
    pushMain();
    console.log('deploy: push ok');
  }

  const url = LIVE_URL.replace(/\/+$/, '');
  console.log(`deploy: waiting for GitHub Pages at ${url} …`);
  const results = await verifyWithRetries(url);
  let allOk = true;
  for (const r of results) {
    const extra = r.count ? ` · ${r.count} entries, last ${r.last}` : '';
    console.log(`deploy: verify ${r.path} HTTP ${r.status}${r.ok ? ' ok' : ' FAIL'}${extra}`);
    if (!r.ok) allOk = false;
  }
  if (!allOk) die('live verification failed');
  console.log(`deploy: live ${url}/`);
}

main().catch((err) => {
  console.error('deploy: ' + (err && err.message ? err.message : 'unknown error'));
  process.exit(1);
});
