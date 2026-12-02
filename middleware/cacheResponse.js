const cache = require('../services/cache');

// только «весь список» и «запись по номеру»: другие написания того же адреса (/01, лишний слэш) не плодят ключи
const CACHEABLE = /^\/([1-9]\d{0,8})?$/;

// Кеширует ответ открытого GET-маршрута. Только для данных, одинаковых для всех посетителей.
// Заголовок X-Cache показывает, откуда пришёл ответ: HIT — из Redis, MISS — из базы
module.exports = (namespace, ttlSeconds = 300) => async (req, res, next) => {
  // адреса с параметрами не кешируются: их можно придумать сколько угодно и забить память
  if (req.method !== 'GET' || req.originalUrl.includes('?') || !CACHEABLE.test(req.path)) return next();
  const entry = await cache.read(namespace, `${req.baseUrl.toLowerCase()}${req.path}`);
  if (!entry) return next();

  if (entry.body !== null) {
    res.set('X-Cache', 'HIT').type('application/json').send(entry.body);
    return undefined;
  }

  res.set('X-Cache', 'MISS');
  const json = res.json.bind(res);
  res.json = (data) => {
    if (res.statusCode === 200) cache.write(entry.slot, JSON.stringify(data), ttlSeconds);
    return json(data);
  };
  return next();
};
