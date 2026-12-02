const hub = require('../hub');
const { bus, EVENTS } = require('../bus');
const { createLimiter } = require('../limiter');
const slotHolds = require('../../services/slotHolds');
const { Appointment, Doctor } = require('../../models');
const { SLOT_TIMES, bookableDates, slotsFor, loadBusy } = require('../../utils/schedule');

const { rooms } = hub;

const acquireLimiter = createLimiter({ capacity: 6, refillPerSecond: 0.3 });

const reply = (ack, payload) => { if (typeof ack === 'function') ack(payload); };

const refusal = (code, status, error, extra = {}) => ({ ok: false, code, status, error, ...extra });

const isPatient = (identity) => identity?.role === 'patient' && Boolean(identity.patientId);


async function isFreeInDatabase(doctorId, date, time) {
  const busy = await loadBusy(Appointment, doctorId, [date]);
  return Boolean(slotsFor(date, busy.get(date)).find((slot) => slot.time === time)?.free);
}

async function acquire(socket, data, ack) {
  const { identity } = socket.data;
  if (!identity) return reply(ack, refusal('login', 401, 'Войдите в аккаунт, чтобы выбрать время'));
  if (!isPatient(identity)) return reply(ack, refusal('forbidden', 403, 'Выбирать талоны могут только пациенты'));
  if (!acquireLimiter.take(`h${identity.userId}`)) return reply(ack, refusal('rate', 429, 'Слишком часто. Подождите несколько секунд'));

  const doctorId = Number(data?.doctorId);
  const date = typeof data?.date === 'string' ? data.date : '';
  const time = typeof data?.time === 'string' ? data.time : '';
  if (!Number.isInteger(doctorId) || doctorId < 1 || !bookableDates().includes(date) || !SLOT_TIMES.includes(time)) {
    return reply(ack, refusal('invalid', 400, 'На это время запись недоступна'));
  }

  try {
    if (!(await Doctor.count({ where: { id: doctorId, isActive: true } }))) {
      return reply(ack, refusal('invalid', 400, 'Врач не найден или не ведёт приём'));
    }
    if (!(await isFreeInDatabase(doctorId, date, time))) {
      return reply(ack, refusal('taken', 409, 'Этот талон уже занят. Выберите другое время'));
    }
  } catch (err) {
    console.error(`Realtime holds: не удалось проверить талон: ${err.message}`);
    return reply(ack, refusal('unavailable', 503, 'Не удалось проверить талон. Повторите попытку'));
  }

  const result = slotHolds.acquire({ userId: identity.userId, socketId: socket.id, doctorId, date, time });
  if (result.ok) return reply(ack, { ok: true, ttlMs: result.ttlMs });
  if (result.code === 'cooldown') {
    const seconds = Math.ceil(result.retryAfterMs / 1000);
    return reply(ack, refusal('cooldown', 429, `Вы только что держали это время. Подождите ${seconds} с или выберите другое`, { retryAfterMs: result.retryAfterMs }));
  }
  return reply(ack, refusal('taken', 409, 'Этот талон сейчас выбирает другой пациент'));
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;

  slotHolds.events.on('changed', ({ doctorId, date, time, held }) => {
    hub.emit(rooms.slots(doctorId), 'hold:changed', { doctorId, date, time, held });
  });
  slotHolds.events.on('ended', ({ socketId, doctorId, date, time, reason }) => {
    hub.emit(socketId, 'hold:ended', { doctorId, date, time, reason });
  });
  bus.on(EVENTS.APPOINTMENT_CHANGED, (event) => {
    if (event.action === 'booked' || event.action === 'rescheduled') slotHolds.releaseSlot(event.doctorId, event.date, event.time, 'booked');
  });
}

function register(socket) {
  wire();

  socket.on('hold:acquire', (data, ack) => {
    acquire(socket, data, ack).catch((err) => {
      console.error(`Realtime holds: ${err?.stack || err}`);
      reply(ack, refusal('unavailable', 500, 'Внутренняя ошибка сервера'));
    });
  });

  socket.on('hold:release', (data, ack) => {
    const { identity } = socket.data;
    if (identity) slotHolds.release(identity.userId, socket.id);
    reply(ack, { ok: true });
  });

  socket.on('disconnect', () => slotHolds.releaseSocket(socket.id));
}

module.exports = { register };
