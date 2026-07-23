const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authRequired } = require('../middleware/auth');
const { findById, publicUser, searchUsers } = require('../db');
const { createJsonStore } = require('../lib/jsonStore');

const router = express.Router();
const followsStore = createJsonStore('data/follows.json', []);
const messagesStore = createJsonStore('data/messages.json', []);
const foldersStore = createJsonStore('data/folders.json', []);
const historyStore = createJsonStore('data/history.json', {});
const articlesStore = createJsonStore('data/articles.json', []);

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

function getFollows() {
  const list = followsStore.read();
  return Array.isArray(list) ? list : [];
}

function getArticles() {
  const list = articlesStore.read();
  return Array.isArray(list) ? list : [];
}

function getFolders() {
  const list = foldersStore.read();
  return Array.isArray(list) ? list : [];
}

function ensureDefaultFolder(userId) {
  const folders = getFolders();
  let def = folders.find((f) => f.userId === userId && f.isDefault);
  if (!def) {
    def = {
      id: uuidv4(),
      userId,
      name: '默认收藏夹',
      isPublic: true,
      isDefault: true,
      articleIds: [],
      createdAt: new Date().toISOString()
    };
    folders.push(def);
    foldersStore.write(folders);
  }
  return def;
}

function articleCard(a) {
  return {
    id: a.id,
    type: a.type === 'photo' ? 'photo' : 'article',
    title: a.title,
    excerpt: a.excerpt,
    category: a.category,
    tags: a.tags || [],
    date: a.date,
    images: Array.isArray(a.images) ? a.images : [],
    views: a.views || 0,
    authorId: a.authorId,
    authorName: a.authorName
  };
}

function countsFor(userId) {
  const follows = getFollows();
  return {
    following: follows.filter((f) => f.followerId === userId).length,
    followers: follows.filter((f) => f.followingId === userId).length
  };
}

function isFollowing(followerId, followingId) {
  if (!followerId || !followingId) return false;
  return getFollows().some((f) => f.followerId === followerId && f.followingId === followingId);
}

/** 按用户名 / 昵称搜索账号 */
router.get('/users/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ users: [] });
  res.json({ users: searchUsers(q, 20) });
});

/** 用户资料卡 / 个人中心 */
router.get('/users/:id/profile', (req, res) => {
  const target = findById(req.params.id);
  if (!target) return res.status(404).json({ message: '用户不存在' });

  const me = optionalUser(req);
  const isSelf = !!(me && me.id === target.id);
  const articles = getArticles();
  const folders = getFolders().filter((f) => f.userId === target.id);
  const visibleFolders = isSelf ? folders : folders.filter((f) => f.isPublic);
  const counts = countsFor(target.id);

  const published = articles
    .filter((a) => a.authorId === target.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map(articleCard);

  const liked = articles.filter((a) => (a.likes || []).includes(target.id)).map(articleCard);

  let favorites = [];
  if (isSelf || visibleFolders.length) {
    const ids = new Set();
    visibleFolders.forEach((f) => (f.articleIds || []).forEach((id) => ids.add(id)));
    (articles.filter((a) => (a.favorites || []).includes(target.id)) || []).forEach((a) => ids.add(a.id));
    favorites = articles.filter((a) => ids.has(a.id)).map(articleCard);
  }

  let recent = [];
  if (isSelf) {
    const hist = historyStore.read() || {};
    const mine = Array.isArray(hist[target.id]) ? hist[target.id] : [];
    recent = mine
      .slice()
      .sort((a, b) => (a.viewedAt < b.viewedAt ? 1 : -1))
      .slice(0, 30)
      .map((h) => {
        const art = articles.find((a) => a.id === h.articleId);
        return art ? { ...articleCard(art), viewedAt: h.viewedAt } : null;
      })
      .filter(Boolean);
  }

  res.json({
    user: publicUser(target),
    isSelf,
    following: isFollowing(me?.id, target.id),
    counts,
    published,
    liked: isSelf ? liked : liked.filter(() => true),
    favorites: isSelf || visibleFolders.some((f) => f.isPublic) ? favorites : [],
    recent,
    folders: visibleFolders.map((f) => ({
      id: f.id,
      name: f.name,
      isPublic: !!f.isPublic,
      isDefault: !!f.isDefault,
      count: (f.articleIds || []).length,
      articles: (f.articleIds || [])
        .map((id) => articles.find((a) => a.id === id))
        .filter(Boolean)
        .map(articleCard)
    }))
  });
});

/** 悬停快捷菜单用的精简信息 */
router.get('/users/:id/card', (req, res) => {
  const target = findById(req.params.id);
  if (!target) return res.status(404).json({ message: '用户不存在' });
  const me = optionalUser(req);
  const counts = countsFor(target.id);
  const articleCount = getArticles().filter((a) => a.authorId === target.id).length;
  res.json({
    user: publicUser(target),
    isSelf: !!(me && me.id === target.id),
    following: isFollowing(me?.id, target.id),
    counts,
    articleCount
  });
});

router.post('/users/:id/follow', authRequired, (req, res) => {
  const targetId = req.params.id;
  if (targetId === req.user.id) {
    return res.status(400).json({ message: '不能关注自己' });
  }
  if (!findById(targetId)) return res.status(404).json({ message: '用户不存在' });

  let follows = getFollows();
  const exists = follows.find((f) => f.followerId === req.user.id && f.followingId === targetId);
  if (exists) {
    follows = follows.filter((f) => !(f.followerId === req.user.id && f.followingId === targetId));
    followsStore.write(follows);
    return res.json({ following: false, counts: countsFor(targetId), message: '已取消关注' });
  }

  follows.push({
    followerId: req.user.id,
    followingId: targetId,
    createdAt: new Date().toISOString()
  });
  followsStore.write(follows);
  res.json({ following: true, counts: countsFor(targetId), message: '关注成功' });
});

router.get('/users/:id/follows', (req, res) => {
  const type = req.query.type === 'followers' ? 'followers' : 'following';
  const follows = getFollows();
  const ids =
    type === 'followers'
      ? follows.filter((f) => f.followingId === req.params.id).map((f) => f.followerId)
      : follows.filter((f) => f.followerId === req.params.id).map((f) => f.followingId);

  const me = optionalUser(req);
  const users = ids
    .map((id) => findById(id))
    .filter(Boolean)
    .map((u) => ({
      ...publicUser(u),
      following: isFollowing(me?.id, u.id),
      counts: countsFor(u.id)
    }));

  res.json({ type, users });
});

/** 浏览历史 */
router.post('/history/:articleId', authRequired, (req, res) => {
  const articleId = req.params.articleId;
  const articles = getArticles();
  if (!articles.some((a) => a.id === articleId)) {
    return res.status(404).json({ message: '文章不存在' });
  }
  const hist = historyStore.read() || {};
  const uid = req.user.id;
  const list = Array.isArray(hist[uid]) ? hist[uid].filter((h) => h.articleId !== articleId) : [];
  list.unshift({ articleId, viewedAt: new Date().toISOString() });
  hist[uid] = list.slice(0, 50);
  historyStore.write(hist);
  res.json({ message: 'ok' });
});

/** 收藏夹 */
router.get('/folders/mine', authRequired, (req, res) => {
  ensureDefaultFolder(req.user.id);
  const folders = getFolders().filter((f) => f.userId === req.user.id);
  const articles = getArticles();
  res.json({
    folders: folders.map((f) => ({
      id: f.id,
      name: f.name,
      isPublic: !!f.isPublic,
      isDefault: !!f.isDefault,
      articles: (f.articleIds || [])
        .map((id) => articles.find((a) => a.id === id))
        .filter(Boolean)
        .map(articleCard)
    }))
  });
});

router.post('/folders', authRequired, (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 30);
  if (!name) return res.status(400).json({ message: '请输入收藏夹名称' });
  const folders = getFolders();
  const folder = {
    id: uuidv4(),
    userId: req.user.id,
    name,
    isPublic: !!req.body?.isPublic,
    isDefault: false,
    articleIds: [],
    createdAt: new Date().toISOString()
  };
  folders.push(folder);
  foldersStore.write(folders);
  res.status(201).json({ folder, message: '收藏夹已创建' });
});

router.patch('/folders/:id', authRequired, (req, res) => {
  const folders = getFolders();
  const idx = folders.findIndex((f) => f.id === req.params.id && f.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ message: '收藏夹不存在' });
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    folders[idx].name = req.body.name.trim().slice(0, 30);
  }
  if (typeof req.body?.isPublic === 'boolean') {
    folders[idx].isPublic = req.body.isPublic;
  }
  foldersStore.write(folders);
  res.json({ folder: folders[idx], message: '已更新' });
});

router.post('/folders/:id/articles', authRequired, (req, res) => {
  const articleId = String(req.body?.articleId || '');
  const articles = getArticles();
  if (!articles.some((a) => a.id === articleId)) {
    return res.status(404).json({ message: '文章不存在' });
  }
  const folders = getFolders();
  const idx = folders.findIndex((f) => f.id === req.params.id && f.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ message: '收藏夹不存在' });
  const ids = new Set(folders[idx].articleIds || []);
  ids.add(articleId);
  folders[idx].articleIds = [...ids];
  foldersStore.write(folders);

  // 同步文章 favorites
  const aidx = articles.findIndex((a) => a.id === articleId);
  if (aidx !== -1) {
    const fav = new Set(articles[aidx].favorites || []);
    fav.add(req.user.id);
    articles[aidx].favorites = [...fav];
    articlesStore.write(articles);
  }

  res.json({ message: '已加入收藏夹', folder: folders[idx] });
});

router.delete('/folders/:id/articles/:articleId', authRequired, (req, res) => {
  const folders = getFolders();
  const idx = folders.findIndex((f) => f.id === req.params.id && f.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ message: '收藏夹不存在' });
  folders[idx].articleIds = (folders[idx].articleIds || []).filter((id) => id !== req.params.articleId);
  foldersStore.write(folders);
  res.json({ message: '已移出收藏夹', folder: folders[idx] });
});

/** 未读私信数量 */
router.get('/messages/unread-count', authRequired, (req, res) => {
  const msgs = messagesStore.read();
  const list = Array.isArray(msgs) ? msgs : [];
  const unread = list.filter((m) => m.toId === req.user.id && !m.read).length;
  res.json({ unread });
});

/** 私信 */
router.get('/messages/conversations', authRequired, (req, res) => {
  const msgs = messagesStore.read();
  const list = Array.isArray(msgs) ? msgs : [];
  const mine = list.filter((m) => m.fromId === req.user.id || m.toId === req.user.id);
  const map = new Map();
  mine
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .forEach((m) => {
      const otherId = m.fromId === req.user.id ? m.toId : m.fromId;
      if (!map.has(otherId)) {
        const other = findById(otherId);
        map.set(otherId, {
          user: publicUser(other),
          lastMessage: m,
          unread: 0
        });
      }
      if (m.toId === req.user.id && !m.read) {
        map.get(otherId).unread += 1;
      }
    });
  res.json({ conversations: [...map.values()] });
});

router.get('/messages/with/:userId', authRequired, (req, res) => {
  const other = findById(req.params.userId);
  if (!other) return res.status(404).json({ message: '用户不存在' });
  const msgs = messagesStore.read();
  const list = (Array.isArray(msgs) ? msgs : [])
    .filter(
      (m) =>
        (m.fromId === req.user.id && m.toId === other.id) ||
        (m.fromId === other.id && m.toId === req.user.id)
    )
    .sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));

  // 标记已读
  let changed = false;
  const all = Array.isArray(msgs) ? msgs : [];
  all.forEach((m) => {
    if (m.fromId === other.id && m.toId === req.user.id && !m.read) {
      m.read = true;
      changed = true;
    }
  });
  if (changed) messagesStore.write(all);

  res.json({ user: publicUser(other), messages: list });
});

router.post('/messages', authRequired, (req, res) => {
  const toId = String(req.body?.toId || '');
  const content = String(req.body?.content || '').trim().slice(0, 1000);
  if (!toId || !findById(toId)) return res.status(404).json({ message: '收件人不存在' });
  if (toId === req.user.id) return res.status(400).json({ message: '不能私信自己' });
  if (!content) return res.status(400).json({ message: '消息不能为空' });

  const msgs = messagesStore.read();
  const list = Array.isArray(msgs) ? msgs : [];
  const message = {
    id: uuidv4(),
    fromId: req.user.id,
    toId,
    content,
    createdAt: new Date().toISOString(),
    read: false
  };
  list.push(message);
  messagesStore.write(list);
  res.status(201).json({ message, tip: '发送成功' });
});

// 兼容：导出 readUsers 若未导出则不破坏
module.exports = router;
