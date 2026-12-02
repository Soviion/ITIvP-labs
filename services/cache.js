const { getRedis, onRedisReady } = require('../config/redis');

// Кеш в Redis с «версией» раздела. Любое изменение данных увеличивает версию, и все старые записи раздела перестают
// читаться (удалять их по одной не нужно, они исчезнут по сроку жизни). Версия читается до обращения к базе,
// поэтому ответ, собранный из старых данных, не может попасть под новую версию. Без Redis кеша просто нет.

const NAMESPACES = ['directory']; // directory — открытый справочник врачей и специальностей
const versionKey = (namespace) => `cache:${namespace}:version`;

const report = (err) => console.error(`Кеш: ошибка Redis: ${err.message}`);

// null — кеш недоступен; иначе { slot, body }: body === null, если записи ещё нет
async function read(namespace, id) {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const version = (await redis.get(versionKey(namespace))) ?? '0';
    const slot = `cache:${namespace}:${version}:${id}`;
    return { slot, body: await redis.get(slot) };
  } catch (err) {
    report(err);
    return null;
  }
}

async function write(slot, body, ttlSeconds) {
  await getRedis()?.set(slot, body, 'EX', ttlSeconds).catch(report);
}

async function invalidate(namespace) {
  await getRedis()?.incr(versionKey(namespace)).catch(report);
}

// пока связи с Redis не было (или сервер только запустился после миграций), данные могли измениться
onRedisReady(() => NAMESPACES.forEach(invalidate));

module.exports = { read, write, invalidate };
