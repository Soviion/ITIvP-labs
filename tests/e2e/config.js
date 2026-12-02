// Настройки автотестов.
// Адрес сайта и данные для входа можно задать переменными окружения:
//   BASE_URL       - адрес клиента (по умолчанию http://localhost:5173)
//   TEST_EMAIL     - почта существующего пациента
//   TEST_PASSWORD  - его пароль
// Если почта и пароль не заданы, берётся первый пациент из patient-passwords.local.txt
// (файл создаёт npm run patients:seed, в git он не попадает).
const fs = require('fs');
const path = require('path');

function readFirstPatient() {
  const file = path.join(__dirname, '..', '..', 'patient-passwords.local.txt');
  if (!fs.existsSync(file)) return {};
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  // строка: ФИО <tab> почта <tab> телефон <tab> пароль; первая строка - заголовок
  const parts = (lines[1] || '').split('\t');
  return { email: parts[1], password: parts[3] };
}

const fromFile = readFirstPatient();

module.exports = {
  BASE_URL: process.env.BASE_URL || 'http://localhost:5173',
  TIMEOUT: 10000, // сколько секунд ждём элемент (мс)
  EMAIL: process.env.TEST_EMAIL || fromFile.email,
  PASSWORD: process.env.TEST_PASSWORD || fromFile.password,
};
