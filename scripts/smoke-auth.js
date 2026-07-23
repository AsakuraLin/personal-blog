const { spawn } = require('child_process');

const p = spawn('node', ['server/index.js'], {
  cwd: require('path').join(__dirname, '..'),
  stdio: ['ignore', 'pipe', 'pipe']
});

p.stdout.on('data', (d) => process.stdout.write(d));
p.stderr.on('data', (d) => process.stderr.write(d));

async function run() {
  await new Promise((r) => setTimeout(r, 900));
  const base = 'http://localhost:3000';
  const name = 'u' + String(Date.now()).slice(-8);

  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: name, password: '123456', nickname: '测试用户' })
  });
  const regData = await reg.json();
  console.log('REGISTER', reg.status, regData.message, !!regData.token);

  const me = await fetch(`${base}/api/auth/me`, {
    headers: { Authorization: 'Bearer ' + regData.token }
  });
  const meData = await me.json();
  console.log('ME', me.status, meData.user && meData.user.nickname);

  const bad = await fetch(`${base}/api/user/verify-password`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + regData.token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ password: 'wrong' })
  });
  console.log('VERIFY_BAD', bad.status, (await bad.json()).message);

  const ok = await fetch(`${base}/api/user/verify-password`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + regData.token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ password: '123456' })
  });
  console.log('VERIFY_OK', ok.status, (await ok.json()).message);

  const pw = await fetch(`${base}/api/user/password`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer ' + regData.token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ oldPassword: '123456', newPassword: '654321' })
  });
  const pwData = await pw.json();
  console.log('PASSWORD', pw.status, pwData.message, pwData.requireRelogin);
}

run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    p.kill();
  });
