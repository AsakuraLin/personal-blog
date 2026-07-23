const fs = require('fs');
const path = require('path');

function createJsonStore(relativePath, emptyValue = []) {
  const filePath = path.join(__dirname, '..', '..', relativePath);

  function ensure() {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(emptyValue, null, 2), 'utf8');
    }
  }

  function read() {
    ensure();
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return Array.isArray(emptyValue) ? [] : emptyValue;
    }
  }

  function write(data) {
    ensure();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  return { read, write, filePath };
}

module.exports = { createJsonStore };
