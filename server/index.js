const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const skillsRoutes = require('./routes/skills');
const projectsRoutes = require('./routes/projects');
const articlesRoutes = require('./routes/articles');
const socialRoutes = require('./routes/social');
const aboutRoutes = require('./routes/about');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');

const uploadsDir = path.join(ROOT, 'uploads', 'avatars');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(ROOT, 'uploads')));
// posts 子目录随 uploads 一并托管
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/skills', skillsRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/articles', articlesRoutes);
app.use('/api', socialRoutes);
app.use('/api/about', aboutRoutes);

app.use(express.static(ROOT, {
  extensions: ['html'],
  index: 'index.html'
}));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: '接口不存在' });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`个人博客页面已启动: http://localhost:${PORT}`);
});
