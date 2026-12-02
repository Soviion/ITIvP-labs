require('dotenv').config({ quiet: true });

const mongoose = require('mongoose');

const STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];
const MAX_RETRY_MS = 30_000;

const isEnabled = () => Boolean(process.env.MONGO_URI);
const isConnected = () => mongoose.connection.readyState === 1;

let retryTimer = null;
let closing = false;

// Обрывы уже установленного соединения драйвер восстанавливает сам, здесь о них только пишется в журнал
let wasConnected = false;
let lost = false;
// close() сначала посылает 'disconnecting': так намеренное отключение (в том числе из скриптов) не считается обрывом
mongoose.connection.on('disconnecting', () => { closing = true; });
mongoose.connection.on('disconnected', () => {
  if (closing || lost || !wasConnected) return;
  lost = true;
  console.warn('MongoDB: соединение потеряно, переподключаемся');
});
mongoose.connection.on('connected', () => {
  if (lost) console.log('MongoDB: соединение восстановлено');
  lost = false;
  wasConnected = true;
});

// Вызывается при каждом подключении и переподключении (событие 'connected' Mongoose посылает в обоих случаях):
// например, чтобы пересобрать очередь доставки сообщений
const onMongoConnected = (listener) => mongoose.connection.on('connected', listener);

async function attempt(number) {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
    // если с первого раза не вышло, индексы (в том числе уникальные) могли не создаться — создаём сейчас
    if (number > 1) {
      await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()))
        .catch((err) => console.error(`MongoDB: не удалось создать индексы: ${err.message}`));
    }
    return true;
  } catch (err) {
    console.error(`MongoDB connection error: ${err.message}`);
    return false;
  }
}

// Первое подключение драйвер сам не повторяет: если база была недоступна при старте (например, сервер с ней
// поднялся позже), без этого личные дела и чат не заработали бы до перезапуска приложения
function scheduleRetry(number) {
  if (closing) return;
  const delay = Math.min(2000 * 2 ** (number - 2), MAX_RETRY_MS);
  retryTimer = setTimeout(async () => {
    if (!closing && !(await attempt(number))) scheduleRetry(number + 1);
  }, delay);
  retryTimer.unref(); // повторы не должны удерживать процесс (скрипты после работы завершаются)
}

async function connectMongo() {
  if (!isEnabled()) {
    console.warn('MongoDB: MONGO_URI не задан в .env — маршруты /mongo/* отключены');
    return false;
  }
  closing = false;
  const connected = await attempt(1);
  if (!connected) scheduleRetry(2);
  return connected;
}

async function disconnectMongo() {
  closing = true;
  clearTimeout(retryTimer);
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

const mongoStatus = () => ({
  enabled: isEnabled(),
  state: STATES[mongoose.connection.readyState] ?? 'unknown',
  host: isConnected() ? mongoose.connection.host : null,
  database: isConnected() ? mongoose.connection.name : null,
});

module.exports = { connectMongo, disconnectMongo, onMongoConnected, isEnabled, isConnected, mongoStatus };
