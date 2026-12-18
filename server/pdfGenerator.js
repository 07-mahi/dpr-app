const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { buildHtml } = require('./htmlTemplate');
async function renderHtmlToPdf(html, outPath) {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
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
