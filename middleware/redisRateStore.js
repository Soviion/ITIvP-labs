const { MemoryStore } = require('express-rate-limit');
const { getRedis } = require('../config/redis');

// Хранилище счётчиков для express-rate-limit. В Redis они переживают перезапуск и обновление сервера: иначе подбор
// пароля можно было бы продолжать после каждого деплоя. Пока Redis недоступен, счёт идёт в памяти процесса.

// увеличить счётчик и задать ему срок жизни одной неделимой операцией: ключ без срока остался бы навсегда
const INCREMENT = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {hits, ttl}`;

// успешный запрос не считается попыткой; ниже нуля и без существующего ключа не опускаемся
const DECREMENT = `
if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then
  redis.call('DECR', KEYS[1])
end
return 0`;

const report = (err) => console.error(`Ограничение запросов: ошибка Redis, считаем в памяти: ${err.message}`);

class RedisRateStore {
  constructor(name) {
    this.prefix = `ratelimit:${name}:`;
    this.localKeys = false; // счётчики общие для всех копий сервера
    this.memory = new MemoryStore();
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.memory.init(options);
  }

  async increment(key) {
    const redis = getRedis();
    if (redis) {
      try {
        const [hits, ttl] = await redis.eval(INCREMENT, 1, this.prefix + key, this.windowMs);
        return { totalHits: Number(hits), resetTime: new Date(Date.now() + Number(ttl)) };
      } catch (err) {
        report(err);
      }
    }
    return this.memory.increment(key);
  }

  async decrement(key) {
    const redis = getRedis();
    if (redis) {
      try {
        await redis.eval(DECREMENT, 1, this.prefix + key);
        return;
      } catch (err) {
        report(err);
      }
    }
    await this.memory.decrement(key);
  }

  async resetKey(key) {
    await this.memory.resetKey(key);
    await getRedis()?.del(this.prefix + key).catch(report);
  }

  shutdown() {
    this.memory.shutdown();
  }
}

module.exports = RedisRateStore;
