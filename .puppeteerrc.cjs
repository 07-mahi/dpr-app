const { join } = require('path');

/**
 * Pins Puppeteer's browser cache to a folder inside the project, instead of the
 * default ~/.cache/puppeteer (home directory). On some hosts (Railway included),
 * the build step and the running app don't reliably agree on what "home directory"
 * means, which causes "Could not find Chrome" even though the download succeeded.
 * Keeping the cache inside the project directory avoids that mismatch entirely.
 */
module.exports = {
  cacheDirectory: join(__dirname, '.cache', 'puppeteer'),
};
