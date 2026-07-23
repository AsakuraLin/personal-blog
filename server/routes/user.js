const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { updateUser, publicUser } = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

const avatarDir = path.join(__dirname, '..', '..', 'uploads', 'avatars');
if (!fs.existsSync(avatarDir)) {
  fs.mkdirSync(avatarDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, avatarDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const safeExt = ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext) ? ext : '.png';
    cb(null, `${req.user.id}-${Date.now()}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('仅支持上传图片文件'));
    }
    cb(null, true);
  }
});

router.put('/profile', authRequired, (req, res) => {
  const { nickname } = req.body || {};
  if (!nickname || !String(nickname).trim()) {
    return res.status(400).json({ message: '昵称不能为空' });
  }
  if (String(nickname).trim().length > 24) {
    return res.status(400).json({ message: '昵称不能超过 24 个字符' });
  }

  const updated = updateUser(req.user.id, { nickname: String(nickname).trim() });
  res.json({ message: '昵称已更新', user: publicUser(updated) });
});

router.post('/avatar', authRequired, (req, res) => {
  upload.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || '上传失败' });
    }
    if (!req.file) {
      return res.status(400).json({ message: '请选择头像图片' });
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;
    const old = req.user.avatar;
    const updated = updateUser(req.user.id, { avatar: avatarUrl });

    if (old && old.startsWith('/uploads/avatars/') && !old.includes('default.svg')) {
      const oldPath = path.join(__dirname, '..', '..', old.replace(/^\//, ''));
      fs.promises.unlink(oldPath).catch(() => {});
    }

    res.json({ message: '头像已更新', user: publicUser(updated) });
  });
});

router.post('/verify-password', authRequired, async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ message: '请输入原密码' });
    }
    const ok = await bcrypt.compare(String(password), req.user.passwordHash);
    if (!ok) {
      return res.status(400).json({ message: '原密码不正确' });
    }
    res.json({ message: '原密码正确', verified: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '验证失败，请稍后重试' });
  }
});

router.put('/password', authRequired, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: '请填写原密码和新密码' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: '新密码至少 6 位' });
    }
    if (String(oldPassword) === String(newPassword)) {
      return res.status(400).json({ message: '新密码不能与原密码相同' });
    }

    const ok = await bcrypt.compare(String(oldPassword), req.user.passwordHash);
    if (!ok) {
      return res.status(400).json({ message: '原密码不正确' });
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    updateUser(req.user.id, { passwordHash });

    res.json({
      message: '你已修改密码，请重新登录',
      requireRelogin: true
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '修改密码失败，请稍后重试' });
  }
});

module.exports = router;
