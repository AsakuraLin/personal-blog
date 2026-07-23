const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authRequired } = require('../middleware/auth');
const { createJsonStore } = require('../lib/jsonStore');
const { optionalUser, resolveViewUserId, ensureByUserShape } = require('../lib/userScoped');

const router = express.Router();
const store = createJsonStore('data/skills.json', { byUser: {} });

function normalizeSkills(input) {
  if (!Array.isArray(input)) return null;
  if (input.length > 24) return null;

  return input.map((item) => {
    const title = String(item.title || '').trim().slice(0, 40);
    const tags = Array.isArray(item.tags)
      ? item.tags
          .map((t) => String(t || '').trim().slice(0, 24))
          .filter(Boolean)
          .slice(0, 20)
      : [];
    return {
      id: (item.id && String(item.id).slice(0, 64)) || uuidv4(),
      title: title || '未命名分类',
      tags
    };
  });
}

function isLegacy(raw) {
  return Array.isArray(raw);
}

function readMap() {
  const { byUser, migrated } = ensureByUserShape(store.read(), isLegacy, (raw) => normalizeSkills(raw) || []);
  if (migrated) store.write({ byUser });
  return byUser;
}

function hasContent(userId) {
  const list = readMap()[userId];
  return Array.isArray(list) && list.some((s) => (s.tags || []).length || s.title);
}

router.get('/', (req, res) => {
  const me = optionalUser(req);
  const map = readMap();
  const userId = resolveViewUserId(req, me, hasContent);
  const skills = userId && Array.isArray(map[userId]) ? map[userId] : [];
  res.json({
    skills,
    userId,
    canEdit: !!(me && userId && me.id === userId)
  });
});

router.put('/', authRequired, (req, res) => {
  const skills = normalizeSkills(req.body?.skills);
  if (!skills) {
    return res.status(400).json({ message: '技能数据格式不正确' });
  }
  const map = readMap();
  map[req.user.id] = skills;
  store.write({ byUser: map });
  res.json({ message: '技能栈已保存', skills, userId: req.user.id, canEdit: true });
});

module.exports = router;
