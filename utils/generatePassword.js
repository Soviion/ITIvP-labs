const crypto = require('crypto');
const ApiError = require('./ApiError');
const { checkPasswordStrength } = require('./passwordPolicy');

// Пароль для письма: без похожих символов (0/O, 1/l/I), чтобы его можно было спокойно переписать
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const SPECIALS = '!@#$%&*?';

// options.email — пароль не должен содержать часть этой почты
function generatePassword(options = {}) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const body = Array.from({ length: 11 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
    const password = `${body}${SPECIALS[crypto.randomInt(SPECIALS.length)]}${crypto.randomInt(2, 10)}`;
    // подходит под ту же политику, что и пароли пациентов (заглавная, строчная, цифра, спецсимвол)
    if (!checkPasswordStrength(password, options).length) return password;
  }
  throw new ApiError(500, 'Не удалось создать пароль');
}

module.exports = generatePassword;
