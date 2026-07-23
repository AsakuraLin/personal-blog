const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authRequired } = require('../middleware/auth');
const { createJsonStore } = require('../lib/jsonStore');
const { optionalUser, resolveViewUserId, ensureByUserShape } = require('../lib/userScoped');

const router = express.Router();
const store = createJsonStore('data/projects.json', { byUser: {} });
const COVERS = ['cover-a', 'cover-b', 'cover-c', 'cover-d'];

function normalize(input) {
  if (!Array.isArray(input) || input.length > 24) return null;
  return input.map((item, index) => {
    const tags = Array.isArray(item.tags)
      ? item.tags.map((t) => String(t || '').trim().slice(0, 24)).filter(Boolean).slice(0, 12)
      : String(item.tags || '')
          .split(/[,，]/)
          .map((t) => t.trim().slice(0, 24))
          .filter(Boolean)
          .slice(0, 12);

    const cover = COVERS.includes(item.cover) ? item.cover : COVERS[index % COVERS.length];

    return {
      id: (item.id && String(item.id).slice(0, 64)) || uuidv4(),
      title: String(item.title || '').trim().slice(0, 60) || '未命名项目',
      description: String(item.description || '').trim().slice(0, 300),
      tags,
      link: String(item.link || '').trim().slice(0, 300),
      linkText: String(item.linkText || '查看详情').trim().slice(0, 20) || '查看详情',
      cover
    };
  });
}

function isLegacy(raw) {
  return Array.isArray(raw);
}

function readMap() {
  const { byUser, migrated } = ensureByUserShape(store.read(), isLegacy, (raw) => normalize(raw) || []);
  if (migrated) store.write({ byUser });
  return byUser;
}

function hasContent(userId) {
  const list = readMap()[userId];
  return Array.isArray(list) && list.length > 0;
}

router.get('/', (req, res) => {
  const me = optionalUser(req);
  const map = readMap();
  const userId = resolveViewUserId(req, me, hasContent);
  const projects = userId && Array.isArray(map[userId]) ? map[userId] : [];
  res.json({
    projects,
    userId,
    canEdit: !!(me && userId && me.id === userId)
  });
});

router.put('/', authRequired, (req, res) => {
  const projects = normalize(req.body?.projects);
  if (!projects) return res.status(400).json({ message: '项目数据格式不正确' });
  const map = readMap();
  map[req.user.id] = projects;
  store.write({ byUser: map });
  res.json({ message: '项目作品集已保存', projects, userId: req.user.id, canEdit: true });
});

module.exports = router;
