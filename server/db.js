const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, '[]', 'utf8');
  }
}

function readUsers() {
  ensureStore();
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeUsers(users) {
  ensureStore();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function findByUsername(username) {
  return readUsers().find((u) => u.username.toLowerCase() === String(username).toLowerCase());
}

function findById(id) {
  return readUsers().find((u) => u.id === id);
}

function createUser(user) {
  const users = readUsers();
  users.push(user);
  writeUsers(users);
  return user;
}

function updateUser(id, patch) {
  const users = readUsers();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], ...patch, updatedAt: new Date().toISOString() };
  writeUsers(users);
  return users[idx];
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    avatar: user.avatar || '/uploads/avatars/default.svg',
    createdAt: user.createdAt
  };
}

function searchUsers(query, limit = 20) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  return readUsers()
    .filter(
      (u) =>
        String(u.username || '').toLowerCase().includes(q) ||
        String(u.nickname || '').toLowerCase().includes(q)
    )
    .slice(0, limit)
    .map(publicUser);
}

module.exports = {
  findByUsername,
  findById,
  createUser,
  updateUser,
  publicUser,
  readUsers,
  searchUsers
};
