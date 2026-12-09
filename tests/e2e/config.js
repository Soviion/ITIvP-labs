
// BASE_URL клиент http://localhost:5173
// Если почта и пароль не заданы, берётся первый пациент из patient-passwords.local.txt

const fs = require('fs');
const path = require('path');

function readFirstPatient() {
  const file = path.join(__dirname, '..', '..', 'patient-passwords.local.txt');
  if (!fs.existsSync(file)) return {};
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const parts = (lines[1] || '').split('\t');
  return { email: parts[1], password: parts[3] };
}

const fromFile = readFirstPatient();

module.exports = {
  BASE_URL: process.env.BASE_URL || 'http://localhost:5173',
  TIMEOUT: 10000,
  EMAIL: process.env.TEST_EMAIL || fromFile.email,
  PASSWORD: process.env.TEST_PASSWORD || fromFile.password,
};
