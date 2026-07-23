const express = require('express');
const { authRequired } = require('../middleware/auth');
const { createJsonStore } = require('../lib/jsonStore');
const { optionalUser, resolveViewUserId, ensureByUserShape } = require('../lib/userScoped');

const router = express.Router();
const store = createJsonStore('data/about.json', { byUser: {} });

const EMPTY = {
  tagline: '',
  paragraphs: [],
  stats: [
    { value: '', label: '' },
    { value: '', label: '' },
    { value: '', label: '' }
  ],
  portraitMark: '岸'
};

function normalize(body) {
  const paragraphs = Array.isArray(body?.paragraphs)
    ? body.paragraphs.map((p) => String(p || '').trim().slice(0, 500)).filter(Boolean).slice(0, 6)
    : [];

  const stats = Array.isArray(body?.stats)
    ? body.stats.slice(0, 3).map((s) => ({
        value: String(s?.value || '').trim().slice(0, 12),
        label: String(s?.label || '').trim().slice(0, 24)
      }))
    : [];
  while (stats.length < 3) stats.push({ value: '', label: '' });

  return {
    tagline: String(body?.tagline || '').trim().slice(0, 80),
    paragraphs,
    stats,
    portraitMark: String(body?.portraitMark || '岸').trim().slice(0, 2) || '岸'
  };
}

function isLegacy(raw) {
  return raw && typeof raw === 'object' && !raw.byUser && ('tagline' in raw || 'paragraphs' in raw);
}

function readMap() {
  const { byUser, migrated } = ensureByUserShape(store.read(), isLegacy, (raw) => normalize(raw));
  if (migrated) store.write({ byUser });
  return byUser;
}

function hasContent(userId) {
  const a = readMap()[userId];
  if (!a) return false;
  return !!(a.tagline || (a.paragraphs || []).some((p) => String(p || '').trim()));
}

router.get('/', (req, res) => {
  const me = optionalUser(req);
  const map = readMap();
  const userId = resolveViewUserId(req, me, hasContent);
  const about = userId && map[userId] ? map[userId] : { ...EMPTY, stats: EMPTY.stats.map((s) => ({ ...s })) };
  res.json({
    about,
    userId,
    canEdit: !!(me && userId && me.id === userId)
  });
});

router.put('/', authRequired, (req, res) => {
  const about = normalize(req.body?.about || req.body);
  const map = readMap();
  map[req.user.id] = about;
  store.write({ byUser: map });
  res.json({ message: '个人简介已保存', about, userId: req.user.id, canEdit: true });
});

module.exports = router;
