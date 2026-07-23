const jwt = require('jsonwebtoken');
const { findById, publicUser } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'personal-blog-dev-secret-change-me';

function signToken(user) {
  return jwt.sign({ sub: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: '请先登录' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = findById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: '登录已失效，请重新登录' });
    }
    req.user = user;
    req.publicUser = publicUser(user);
    next();
  } catch {
    return res.status(401).json({ message: '登录已失效，请重新登录' });
  }
}

module.exports = { signToken, authRequired, JWT_SECRET };
