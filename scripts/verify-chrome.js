// Runs right after Puppeteer's Chrome download, as part of `npm install`.
// Confirms the Chrome executable actually exists (not just its containing folder) —
// catches an interrupted/partial download at BUILD time instead of failing silently
// later, the first time someone tries to generate a PDF on the live site.
const fs = require('fs');
const puppeteer = require('puppeteer');

const execPath = puppeteer.executablePath();

if (!fs.existsSync(execPath)) {
  console.error('\n--------------------------------------------------------------');
  console.error('BUILD FAILED: Chrome executable not found after install.');
  console.error('Expected it at:', execPath);
  console.error('The download likely got interrupted. Re-running the build from');
  console.error('scratch (not from a cached layer) usually fixes this.');
  console.error('--------------------------------------------------------------\n');
  process.exit(1);
}

console.log('Chrome executable verified at:', execPath);
