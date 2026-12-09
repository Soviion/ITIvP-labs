const bcrypt = require('bcrypt');
const { User } = require('../models');
const ApiError = require('../utils/ApiError');
const { getBody } = require('../utils/request');
const { normalizeEmail, normalizeCode, requireString } = require('../utils/authInput');
const { assertStrongPassword } = require('../utils/passwordPolicy');
const { bcryptRounds } = require('../config/auth');
const { sendCodeEmail } = require('../services/mailer');
const { issueCode, discardCode, checkCode, CODE_TTL_MINUTES, RESEND_SECONDS } = require('../services/emailCodes');

// Сброс пароля пациента: код из письма → новый пароль. Врачам и администратору пароль меняет администратор.

const findPatient = (email) => User.findOne({ where: { email, role: 'patient' } });

// Шаг 1: отправить код на почту аккаунта
exports.start = async (req, res) => {
  const email = normalizeEmail(getBody(req).email);
  const user = await findPatient(email);
  if (!user) throw new ApiError(404, 'Аккаунт с такой почтой не найден');

  const code = await issueCode({ email, purpose: 'reset', userId: user.id });
  try {
    await sendCodeEmail(email, code, 'reset', CODE_TTL_MINUTES);
  } catch (err) {
    console.error(`Не удалось отправить код на ${email}: ${err.message}`);
    await discardCode({ email, purpose: 'reset' });
    throw new ApiError(502, 'Не удалось отправить письмо. Повторите позже');
  }
  res.json({ message: `Код отправлен на ${email}`, resendAfterSeconds: RESEND_SECONDS, expiresInMinutes: CODE_TTL_MINUTES });
};

// Шаг 2: код и новый пароль. Старые токены перестают действовать (tokenVersion).
exports.complete = async (req, res) => {
  const body = getBody(req);
  const email = normalizeEmail(body.email);
  const code = normalizeCode(body.code);
  const password = requireString(body.password, 'password');
  assertStrongPassword(password, { email }); // до проверки кода: слабый пароль не должен «сжигать» код

  const user = await findPatient(email);
  if (!user) throw new ApiError(404, 'Аккаунт с такой почтой не найден');
  await checkCode({ email, purpose: 'reset', code });

  await user.update({ passwordHash: await bcrypt.hash(password, bcryptRounds), tokenVersion: user.tokenVersion + 1 });
  res.json({ message: 'Пароль изменён. Войдите с новым паролем' });
};
