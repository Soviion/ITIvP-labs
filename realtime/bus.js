const { EventEmitter } = require('events');

const bus = new EventEmitter();

const EVENTS = {
  APPOINTMENT_CHANGED: 'appointment.changed',
  CHAT_READ: 'chat.read', // беседу прочитали через обычный HTTP-запрос: собеседнику нужно показать «прочитано»
};

const toTime = (value) => (value == null ? null : String(value).slice(0, 5));

function describeAppointment(appointment, previous) {
  const plain = typeof appointment.get === 'function' ? appointment.get({ plain: true }) : appointment;
  return {
    id: plain.id,
    doctorId: plain.doctorId,
    patientId: plain.patientId,
    date: plain.date,
    time: toTime(plain.time),
    previous: previous
      ? { doctorId: previous.doctorId, date: previous.date, time: toTime(previous.time) }
      : null,
  };
}

function publishAppointmentChange(action, actor, appointment, previous = null) {
  try {
    bus.emit(EVENTS.APPOINTMENT_CHANGED, { action, actor, ...describeAppointment(appointment, previous) });
  } catch (err) {
    console.error(`Realtime: не удалось опубликовать событие записи: ${err.message}`);
  }
}

module.exports = { bus, EVENTS, publishAppointmentChange };
