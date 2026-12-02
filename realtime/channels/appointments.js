const { Patient } = require('../../models');
const { bus, EVENTS } = require('../bus');
const hub = require('../hub');
const slots = require('./slots');

const { rooms } = hub;

async function onAppointmentChanged(event) {
  slots.announce(event);

  const signal = { id: event.id, action: event.action, actor: event.actor, doctorId: event.doctorId, date: event.date, time: event.time };
  hub.emit(rooms.doctor(event.doctorId), 'appointments:changed', signal);
  if (event.previous && event.previous.doctorId !== event.doctorId) {
    hub.emit(rooms.doctor(event.previous.doctorId), 'appointments:changed', signal);
  }
  hub.emit(rooms.staff, 'appointments:changed', signal);

  const patient = await Patient.findByPk(event.patientId, { attributes: ['userId'] });
  if (patient?.userId) hub.emit(rooms.user(patient.userId), 'appointments:changed', signal);
}

function listen() {
  // слушатель асинхронный: без перехвата ошибки в нём стали бы необработанным отказом и могли бы уронить процесс
  bus.on(EVENTS.APPOINTMENT_CHANGED, (event) => {
    onAppointmentChanged(event).catch((err) => console.error(`Realtime: не удалось разослать изменение записи: ${err.message}`));
  });
}

module.exports = { listen };
