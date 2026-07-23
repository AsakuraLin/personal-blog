const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { findByUsername, createUser, publicUser } = require('../db');
const { signToken, authRequired } = require('../middleware/auth');

const router = express.Router();

function validateCredentials(username, password) {
  if (!username || !password) return '用户名和密码不能为空';
  if (String(username).length < 3 || String(username).length > 20) {
    return '用户名长度为 3–20 个字符';
  }
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/.test(username)) {
    return '用户名仅支持中英文、数字和下划线';
  }
  if (String(password).length < 6) return '密码至少 6 位';
  return null;
}

router.post('/register', async (req, res) => {
  try {
    const { username, password, nickname } = req.body || {};
    const err = validateCredentials(username, password);
    if (err) return res.status(400).json({ message: err });

    if (findByUsername(username)) {
      return res.status(409).json({ message: '该用户名已被注册' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const user = createUser({
      id: uuidv4(),
      username: String(username).trim(),
      nickname: (nickname && String(nickname).trim()) || String(username).trim(),
      passwordHash: hash,
      avatar: '/uploads/avatars/default.svg',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const token = signToken(user);
    res.status(201).json({
      message: '注册成功',
      token,
      user: publicUser(user)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '注册失败，请稍后重试' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ message: '请输入用户名和密码' });
    }

    const user = findByUsername(username);
    if (!user) {
      return res.status(401).json({ message: '用户名或密码错误' });
    }

    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: '用户名或密码错误' });
    }

    const token = signToken(user);
    res.json({
      message: '登录成功',
      token,
      user: publicUser(user)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: '登录失败，请稍后重试' });
  }
});

router.get('/me', authRequired, (req, res) => {
  res.json({ user: req.publicUser });
});

module.exports = router;
