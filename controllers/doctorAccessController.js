const bcrypt = require('bcrypt');
const { User, Doctor } = require('../models');
const ApiError = require('../utils/ApiError');
const { getBody } = require('../utils/request');
const { normalizeEmail } = require('../utils/authInput');
const generatePassword = require('../utils/generatePassword');
const { bcryptRounds, client } = require('../config/auth');
const { sendAccessEmail } = require('../services/mailer');
const clinic = require('../services/documents/clinic');

// POST /doctor/access { email } — открыть доступ новому врачу.
// Пароль создаётся на сервере, сразу записывается в базу вместе с учёткой и уходит на почту в письме.
exports.grantAccess = async (req, res) => {
  if (req.user.role !== 'admin') throw new ApiError(403, 'Открывать доступ новым врачам может только администратор');
  const email = normalizeEmail(getBody(req).email);

  if (await User.findOne({ where: { email } })) {
    throw new ApiError(409, 'Для этой почты доступ уже открыт');
  }

  // если врач с такой почтой уже есть в справочнике и ещё без аккаунта — привязываем учётку к его карточке
  const doctor = await Doctor.findOne({ where: { email } });
  const taken = doctor ? await User.count({ where: { doctorId: doctor.id } }) : 1;

  const password = generatePassword();
  const user = await User.create({
    email,
    passwordHash: await bcrypt.hash(password, bcryptRounds),
    role: 'doctor',
    doctorId: doctor && !taken ? doctor.id : null,
    isVerified: true,
  });

  try {
    await sendAccessEmail(email, password, `${client.origins[0]}/doctor/login`, clinic.name);
  } catch (err) {
    // письмо не ушло — учётку не оставляем, иначе пароль никто не узнает
    await user.destroy();
    console.error(`Письмо о доступе не отправлено: ${err.message}`);
    throw new ApiError(502, 'Не удалось отправить письмо. Проверьте адрес или повторите позже');
  }

  res.status(201).json({ message: `Доступ открыт. Письмо отправлено на ${email}`, email });
};
