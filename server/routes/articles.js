const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { authRequired } = require('../middleware/auth');
const { createJsonStore } = require('../lib/jsonStore');
const { publicUser } = require('../db');

const router = express.Router();
const store = createJsonStore('data/articles.json', []);

const postsDir = path.join(__dirname, '..', '..', 'uploads', 'posts');
if (!fs.existsSync(postsDir)) fs.mkdirSync(postsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, postsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const safe = ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `${req.user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${safe}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 9 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('仅支持图片'));
    cb(null, true);
  }
});

function estimateReadTime(text) {
  const len = String(text || '').replace(/\s/g, '').length;
  const minutes = Math.max(1, Math.ceil(len / 400));
  return `${minutes} 分钟`;
}

function readAll() {
  const list = store.read();
  return Array.isArray(list) ? list : [];
}

function writeAll(list) {
  store.write(list);
}

function engagementDefaults(old = {}) {
  return {
    views: Number(old.views) || 0,
    likes: Array.isArray(old.likes) ? old.likes : [],
    dislikes: Array.isArray(old.dislikes) ? old.dislikes : [],
    favorites: Array.isArray(old.favorites) ? old.favorites : [],
    comments: Array.isArray(old.comments) ? old.comments : []
  };
}

function normalizeImages(input, old) {
  const list = Array.isArray(input)
    ? input
    : typeof input === 'string' && input
      ? (() => {
          try {
            const parsed = JSON.parse(input);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return String(input)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
          }
        })()
      : old?.images || [];

  return list
    .map((url) => String(url || '').trim())
    .filter((url) => url.startsWith('/uploads/posts/') || url.startsWith('/uploads/avatars/'))
    .slice(0, 9);
}

function normalizeOne(item, user, old) {
  const id = (item.id && String(item.id).slice(0, 80)) || uuidv4();
  const type = item.type === 'photo' ? 'photo' : 'article';
  const content = String(item.content || '').trim().slice(0, 20000);
  const images = type === 'photo' ? normalizeImages(item.images, old) : [];
  const title =
    String(item.title || '').trim().slice(0, 100) ||
    (type === 'photo' ? content.slice(0, 30) || '日常照片' : '未命名文章');
  const tags = Array.isArray(item.tags)
    ? item.tags.map((t) => String(t || '').trim().slice(0, 24)).filter(Boolean).slice(0, 12)
    : String(item.tags || '')
        .split(/[,，]/)
        .map((t) => t.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 12);

  let date = String(item.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    date = new Date().toISOString().slice(0, 10);
  }

  const eng = engagementDefaults(old);
  const authorId = old?.authorId || user.id;
  const authorName = old?.authorName || user.nickname || user.username;
  const category =
    String(item.category || '').trim().slice(0, 20) ||
    (type === 'photo' ? '日常' : '随笔');

  return {
    id,
    type,
    title,
    excerpt:
      String(item.excerpt || '').trim().slice(0, 200) ||
      (type === 'photo' ? content.slice(0, 80) || '一张生活记录' : content.slice(0, 80)),
    category,
    tags,
    date,
    readTime: type === 'photo' ? '照片' : estimateReadTime(content),
    content,
    images,
    authorId,
    authorName,
    ...eng
  };
}

function summarize(article, userId) {
  if (!article) return null;
  return {
    id: article.id,
    type: article.type === 'photo' ? 'photo' : 'article',
    title: article.title,
    excerpt: article.excerpt,
    category: article.category,
    tags: article.tags || [],
    date: article.date,
    readTime: article.readTime,
    content: article.content,
    images: Array.isArray(article.images) ? article.images : [],
    authorId: article.authorId || null,
    authorName: article.authorName || '匿名',
    views: article.views || 0,
    likeCount: (article.likes || []).length,
    dislikeCount: (article.dislikes || []).length,
    favoriteCount: (article.favorites || []).length,
    commentCount: (article.comments || []).length,
    liked: userId ? (article.likes || []).includes(userId) : false,
    disliked: userId ? (article.dislikes || []).includes(userId) : false,
    favorited: userId ? (article.favorites || []).includes(userId) : false
  };
}

function optionalUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET } = require('../middleware/auth');
    const { findById } = require('../db');
    const payload = jwt.verify(token, JWT_SECRET);
    return findById(payload.sub) || null;
  } catch {
    return null;
  }
}

function publicComment(c) {
  return {
    id: c.id,
    userId: c.userId,
    userName: c.userName,
    userAvatar: c.userAvatar || '/uploads/avatars/default.svg',
    content: c.content,
    createdAt: c.createdAt,
    parentId: c.parentId || null
  };
}

router.get('/', (req, res) => {
  const user = optionalUser(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  let list = readAll();

  if (q) {
    list = list.filter((a) =>
      [a.title, a.excerpt, a.content, a.category, a.authorName, a.type, ...(a.tags || [])]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  res.json({
    articles: list.map((a) => summarize(a, user?.id))
  });
});

router.post('/upload', authRequired, (req, res) => {
  upload.array('images', 9)(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message || '上传失败' });
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ message: '请选择图片' });
    const urls = files.map((f) => `/uploads/posts/${f.filename}`);
    res.status(201).json({ urls, message: '上传成功' });
  });
});

router.get('/:id', (req, res) => {
  const user = optionalUser(req);
  const list = readAll();
  const idx = list.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: '文章不存在' });

  if (req.query.count === '1') {
    list[idx].views = (Number(list[idx].views) || 0) + 1;
    writeAll(list);
  }

  const article = list[idx];
  res.json({
    article: summarize(article, user?.id),
    comments: (article.comments || []).map(publicComment)
  });
});

router.delete('/:id', authRequired, (req, res) => {
  const list = readAll();
  const idx = list.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: '文章不存在' });
  const article = list[idx];
  if (article.authorId && article.authorId !== req.user.id) {
    return res.status(403).json({ message: '只能删除自己的文章' });
  }
  if (!article.authorId) {
    // 无作者旧数据：仅登录用户可删（兼容）
  }
  list.splice(idx, 1);
  writeAll(list);
  res.json({ message: '文章已删除' });
});

/** 仅保存当前用户自己的文章，其它用户文章保留 */
router.put('/', authRequired, (req, res) => {
  const incoming = req.body?.articles;
  if (!Array.isArray(incoming) || incoming.length > 100) {
    return res.status(400).json({ message: '文章数据格式不正确' });
  }

  const existing = readAll();
  const others = existing.filter((a) => a.authorId && a.authorId !== req.user.id);
  const legacy = existing.filter((a) => !a.authorId);

  // 无作者的旧数据：首次保存的用户可接管编辑列表里出现的那些
  const incomingIds = new Set(incoming.map((a) => a.id).filter(Boolean));
  const legacyKept = legacy.filter((a) => !incomingIds.has(a.id));

  const mine = incoming.map((item) => {
    const old = existing.find((e) => e.id === item.id);
    if (old && old.authorId && old.authorId !== req.user.id) {
      return null;
    }
    return normalizeOne(item, req.user, old);
  }).filter(Boolean);

  const next = [...others, ...legacyKept, ...mine];
  writeAll(next);

  res.json({
    message: '文章已保存',
    articles: next.map((a) => summarize(a, req.user.id))
  });
});

router.post('/:id/react', authRequired, (req, res) => {
  const type = req.body?.type;
  if (!['like', 'dislike', 'favorite'].includes(type)) {
    return res.status(400).json({ message: '无效的操作类型' });
  }

  const list = readAll();
  const idx = list.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: '文章不存在' });

  const article = list[idx];
  const eng = engagementDefaults(article);
  const uid = req.user.id;

  function toggle(arr) {
    const set = new Set(arr);
    if (set.has(uid)) set.delete(uid);
    else set.add(uid);
    return [...set];
  }

  if (type === 'like') {
    eng.likes = toggle(eng.likes);
    eng.dislikes = eng.dislikes.filter((id) => id !== uid);
  } else if (type === 'dislike') {
    eng.dislikes = toggle(eng.dislikes);
    eng.likes = eng.likes.filter((id) => id !== uid);
  } else {
    eng.favorites = toggle(eng.favorites);
    const after = eng.favorites.includes(uid);
    try {
      const { createJsonStore } = require('../lib/jsonStore');
      const { v4: uuidv4 } = require('uuid');
      const foldersStore = createJsonStore('data/folders.json', []);
      let folders = foldersStore.read();
      folders = Array.isArray(folders) ? folders : [];
      let def = folders.find((f) => f.userId === uid && f.isDefault);
      if (!def) {
        def = {
          id: uuidv4(),
          userId: uid,
          name: '默认收藏夹',
          isPublic: true,
          isDefault: true,
          articleIds: [],
          createdAt: new Date().toISOString()
        };
        folders.push(def);
      }
      const set = new Set(def.articleIds || []);
      if (after) set.add(article.id);
      else set.delete(article.id);
      def.articleIds = [...set];
      const di = folders.findIndex((f) => f.id === def.id);
      if (di >= 0) folders[di] = def;
      foldersStore.write(folders);
    } catch {
      /* ignore folder sync errors */
    }
  }

  list[idx] = { ...article, ...eng };
  writeAll(list);
  res.json({ article: summarize(list[idx], uid) });
});

router.post('/:id/comments', authRequired, (req, res) => {
  const content = String(req.body?.content || '').trim().slice(0, 1000);
  const parentId = req.body?.parentId ? String(req.body.parentId).slice(0, 80) : null;
  if (!content) return res.status(400).json({ message: '评论内容不能为空' });

  const list = readAll();
  const idx = list.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: '文章不存在' });

  const article = list[idx];
  const comments = Array.isArray(article.comments) ? article.comments : [];

  if (parentId && !comments.some((c) => c.id === parentId)) {
    return res.status(400).json({ message: '回复的评论不存在' });
  }

  const pub = publicUser(req.user);
  const comment = {
    id: uuidv4(),
    userId: req.user.id,
    userName: pub.nickname || pub.username,
    userAvatar: pub.avatar,
    content,
    parentId,
    createdAt: new Date().toISOString()
  };

  comments.push(comment);
  list[idx] = { ...article, comments };
  writeAll(list);

  res.status(201).json({
    message: '评论已发布',
    comment: publicComment(comment),
    comments: comments.map(publicComment)
  });
});

module.exports = router;
