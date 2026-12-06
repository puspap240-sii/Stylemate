const jwt = require('jsonwebtoken');
const pool = require('./db');

const secret = process.env.APP_SECRET || 'replace-with-a-long-random-string';
const cookieName = 'stylemate_token';

function setLoginCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, secret, { expiresIn: '8h' });
  res.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
  });
}

function clearLoginCookie(res) {
  res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
}

function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies[cookieName];
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch (error) {
    clearLoginCookie(res);
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  pool.execute('SELECT id, name, email, role, is_active, style_preference, preferred_colors, preferred_size FROM users WHERE id = ?', [payload.sub])
    .then(([rows]) => {
      const user = rows[0];
      if (!user || !user.is_active) {
        clearLoginCookie(res);
        return res.status(401).json({ error: 'This account is unavailable.' });
      }
      req.user = user;
      next();
    })
    .catch(next);
}

function optionalAuth(req, res, next) {
  const token = req.cookies && req.cookies[cookieName];
  if (!token) return next();
  try {
    const payload = jwt.verify(token, secret);
    pool.execute('SELECT id, name, email, role, is_active, style_preference, preferred_colors, preferred_size FROM users WHERE id = ?', [payload.sub])
      .then(([rows]) => {
        if (rows[0] && rows[0].is_active) req.user = rows[0];
        next();
      })
      .catch(next);
  } catch (error) {
    next();
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.' });
  next();
}

module.exports = { setLoginCookie, clearLoginCookie, requireAuth, optionalAuth, requireAdmin };
