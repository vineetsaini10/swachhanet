// Creates backend/.env from .env.example with fresh random secrets. Never overwrites an existing file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const target = path.join(root, '.env');
if (fs.existsSync(target)) {
  console.log('backend/.env already exists, leaving it alone.');
} else {
  const text = fs.readFileSync(path.join(root, '.env.example'), 'utf8')
    .replace(/^(JWT_SECRET|JWT_REFRESH_SECRET)=\s*$/gm, (_m, key) => `${key}=${crypto.randomBytes(32).toString('hex')}`);
  fs.writeFileSync(target, text);
  console.log('Created backend/.env with new random secrets.');
}
