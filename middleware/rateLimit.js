const rateLimit = require('express-rate-limit');
const ApiError = require('../utils/ApiError');
const RedisRateStore = require('./redisRateStore');

// name — отдельное пространство ключей в Redis для каждого ограничения
const create = (name, { windowMs, limit, message, skipSuccessfulRequests = false, keyGenerator }) => rateLimit({
  store: new RedisRateStore(name),
  windowMs,
  limit,
  skipSuccessfulRequests,
  ...(keyGenerator ? { keyGenerator } : {}),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.RATE_LIMIT_DISABLED === 'true',
  handler: (req, res, next) => next(new ApiError(429, message)),
});

module.exports = {
  // ИИ-помощник для пациентов (без входа): ограничения по IP, чтобы не выжигали лимит бесплатной модели
  assistantBurst: create('assistantBurst', { windowMs: 60 * 1000, limit: 6, message: 'Слишком много вопросов. Подождите минуту' }),
  assistantHourly: create('assistantHourly', { windowMs: 60 * 60 * 1000, limit: 40, message: 'Вы задали много вопросов за час. Попробуйте позже или загляните в раздел «Контакты и FAQ»' }),
  // подсказка врачу: по врачу, а не по IP
  assistantDoctor: create('assistantDoctor', {
    windowMs: 60 * 60 * 1000, limit: 20, message: 'Слишком много подсказок за час. Попробуйте позже', keyGenerator: (req) => `doctor:${req.user?.id ?? 'unknown'}`,
  }),
  // сброс паролей администратором: письма не должны уходить бесконтрольно
  adminReset: create('adminReset', {
    windowMs: 60 * 60 * 1000, limit: 30, message: 'Слишком много сброшенных паролей за час. Повторите позже', keyGenerator: (req) => `admin:${req.user?.id ?? 'unknown'}`,
  }),
  // общий лимит на все маршруты /auth
  general: create('general', {
    windowMs: 15 * 60 * 1000,
    limit: 100,
    message: 'Слишком много запросов. Повторите попытку через несколько минут',
  }),
  // подбор пароля и кода из приложения: считаются только неудачные попытки
  credentials: create('credentials', {
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    message: 'Слишком много неудачных попыток. Повторите через 15 минут',
  }),
  // регистрация и повторная отправка писем
  mail: create('mail', {
    windowMs: 60 * 60 * 1000,
    limit: 10,
    message: 'Слишком много писем запрошено. Повторите через час',
  }),
};
