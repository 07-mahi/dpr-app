const fs = require('fs');
const path = require('path');
const { buildHtml } = require('./htmlTemplate');

/** Loads a package whether it's published as CommonJS or an ES Module — dynamic
 *  import() handles both correctly, unlike require(), which only works for CommonJS. */
async function loadDefault(pkgName) {
  const mod = await import(pkgName);
  return mod.default || mod;
}

/** Picks the right Chromium for the environment:
 *  - Production (Railway etc.): puppeteer-core + @sparticuz/chromium — a Linux
 *    binary that needs no system packages installed via apt, which is what kept
 *    failing on Railway's build.
 *  - Local development (Windows/Mac): the full `puppeteer` package (a devDependency),
 *    which manages its own downloaded Chrome and works fine on a dev machine. */
async function launchBrowser() {
  if (process.env.NODE_ENV === 'production') {
    const chromium = await loadDefault('@sparticuz/chromium');
    const puppeteer = await loadDefault('puppeteer-core');
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    });
  }
  const puppeteer = require('puppeteer');
  return puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
}

async function renderHtmlToPdf(html, outPath) {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.pdf({ path: outPath, format: 'A4', landscape: true, printBackground: true, margin: { top: '10mm', bottom: '10mm', left: '8mm', right: '8mm' } });
  } finally {
    await browser.close();
  }
  return outPath;
}

async function generatePdf(finalData, outPath, uploadsDir) {
  const html = buildHtml(finalData, uploadsDir);
  return renderHtmlToPdf(html, outPath);
}

module.exports = { generatePdf, renderHtmlToPdf };
