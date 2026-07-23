const { readUsers, findById } = require('../db');

function optionalUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET } = require('../middleware/auth');
    const payload = jwt.verify(token, JWT_SECRET);
    return findById(payload.sub) || null;
  } catch {
    return null;
  }
}

/**
 * Resolve whose content to show:
 * 1) ?userId= 指定用户
 * 2) 已登录 → 自己的
 * 3) 游客 → 站内第一个有内容的用户，否则第一个用户
 */
function resolveViewUserId(req, me, hasContentFn) {
  const q = String(req.query.userId || '').trim();
  if (q && findById(q)) return q;
  if (me) return me.id;

  const users = readUsers();
  for (const u of users) {
    if (hasContentFn(u.id)) return u.id;
  }
  return users[0]?.id || null;
}

function ensureByUserShape(raw, isLegacyFn, legacyConvertFn) {
  if (raw && typeof raw === 'object' && raw.byUser && typeof raw.byUser === 'object') {
    return { byUser: { ...raw.byUser }, migrated: false };
  }
  if (isLegacyFn(raw)) {
    const ownerId = readUsers()[0]?.id;
    const byUser = {};
    if (ownerId) byUser[ownerId] = legacyConvertFn(raw);
    return { byUser, migrated: !!ownerId };
  }
  return { byUser: {}, migrated: false };
}

module.exports = {
  optionalUser,
  resolveViewUserId,
  ensureByUserShape
};
