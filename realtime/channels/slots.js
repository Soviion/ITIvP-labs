const hub = require('../hub');
const slotHolds = require('../../services/slotHolds');

const { rooms } = hub;

function register(socket) {
  socket.on('slots:watch', (data, ack) => {
    const doctorId = Number(data?.doctorId);
    if (!Number.isInteger(doctorId) || doctorId < 1) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    [...socket.rooms].filter((room) => room.startsWith('slots:')).forEach((room) => socket.leave(room));
    socket.join(rooms.slots(doctorId));
    if (typeof ack === 'function') ack({ ok: true, holds: slotHolds.snapshot(doctorId, socket.data.identity?.userId ?? null) });
  });

  socket.on('slots:unwatch', () => {
    [...socket.rooms].filter((room) => room.startsWith('slots:')).forEach((room) => socket.leave(room));
  });
}

function announce(event) {
  const places = [{ doctorId: event.doctorId, date: event.date }];
  if (event.previous && (event.previous.doctorId !== event.doctorId || event.previous.date !== event.date)) {
    places.push({ doctorId: event.previous.doctorId, date: event.previous.date });
  }
  places.forEach((place) => hub.emit(rooms.slots(place.doctorId), 'slots:changed', place));
}

module.exports = { register, announce };
