'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const repoRoot = path.resolve(__dirname, '..');
const workDirectory = path.join(repoRoot, 'work');
fs.mkdirSync(workDirectory, { recursive: true });

function loadPlaywright() {
  try { return require('playwright'); }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    const userProfile = process.env.USERPROFILE || os.homedir();
    const bundled = path.join(userProfile, '.cache', 'codex-runtimes',
      'codex-primary-runtime', 'dependencies', 'node', 'node_modules', 'playwright');
    if (fs.existsSync(bundled)) return require(bundled);
    throw new Error('Playwright is unavailable. Run npm install, then npx playwright install chromium.');
  }
}

const { chromium } = loadPlaywright();
function edgePath() {
  const candidates = [
    process.env.EDGE_EXECUTABLE_PATH,
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ];
  return candidates.find(candidate => candidate && fs.existsSync(candidate));
}

function launchBrowser(options = {}) {
  const executablePath = edgePath();
  return chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}), ...options });
}

function gameUrl(parameters = { test: '1' }) {
  const url = pathToFileURL(path.join(repoRoot, 'game', 'index.html'));
  for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, String(value));
  return url.href;
}

function workPath(filename) { return path.join(workDirectory, filename); }

module.exports = { chromium, launchBrowser, gameUrl, workPath, repoRoot };
