const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const JWT_SECRET = process.env.JWT_SECRET;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const COOKIE_NAME = 'dpr_token';
const TOKEN_TTL = '30d';
if (!JWT_SECRET) {
  console.error('\nJWT_SECRET is not set.\nCopy .env.example to .env and set JWT_SECRET to a long random string, then retry.\n(Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))")\n');
  process.exit(1);
}
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;
async function hashPassword(plain) { const salt = await bcrypt.genSalt(10); return bcrypt.hash(plain, salt); }
function verifyPassword(plain, hash) { return bcrypt.compare(plain, hash); }
function issueToken(user) { return jwt.sign({ sub: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: TOKEN_TTL }); }
function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 30 * 24 * 60 * 60 * 1000 });
}
function clearAuthCookie(res) { res.clearCookie(COOKIE_NAME); }
function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Not signed in' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: payload.sub, email: payload.email, name: payload.name };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid, please sign in again' });
  }
}
async function verifyGoogleToken(idToken) {
  if (!googleClient) throw new Error('Google sign-in is not configured on this server (GOOGLE_CLIENT_ID missing)');
  const ticket = await googleClient.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload || !payload.email) throw new Error('Invalid Google token');
  return { email: payload.email, name: payload.name || payload.email, googleId: payload.sub };
}
function isValidEmail(email) { return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
function isValidPassword(pw) { return typeof pw === 'string' && pw.length >= 8; }
module.exports = { hashPassword, verifyPassword, issueToken, setAuthCookie, clearAuthCookie, requireAuth, verifyGoogleToken, isValidEmail, isValidPassword, COOKIE_NAME };
