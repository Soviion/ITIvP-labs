const { Server } = require('socket.io');
const { client } = require('../config/auth');
const hub = require('./hub');
const { allowRequest, authenticate, scheduleExpiry, startRevalidation } = require('./auth');
const slots = require('./channels/slots');
const appointments = require('./channels/appointments');
const chatChannel = require('./channels/chat');
const holds = require('./channels/holds');
const mood = require('./channels/mood');

const { rooms } = hub;

const MAX_SOCKETS_PER_USER = 8;
const MAX_GUESTS_PER_IP = 20;

function attachRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: client.origins },
    allowRequest,
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 25000,
    pingTimeout: 20000,
  });
  hub.setIo(io);

  io.use(authenticate);
  io.on('connection', onConnection);

  appointments.listen();
  startRevalidation(io);
  return io;
}

const guestsFrom = (io, address) => [...io.sockets.sockets.values()].filter((item) => !item.data.identity && item.handshake.address === address).length;

function onConnection(socket) {
  const io = hub.getIo();
  const { identity } = socket.data;

  if (!identity && guestsFrom(io, socket.handshake.address) > MAX_GUESTS_PER_IP) {
    socket.emit('connection:refused', { reason: 'limit' });
    socket.disconnect(true);
    return;
  }
  if (identity && hub.size(rooms.user(identity.userId)) >= MAX_SOCKETS_PER_USER) {
    socket.emit('connection:refused', { reason: 'limit' });
    socket.disconnect(true);
    return;
  }

  slots.register(socket); 
  holds.register(socket); 
  mood.register(socket); 

  if (!identity) {
    chatChannel.register(socket); // гостю чат отвечает отказом «войдите»
    return;
  }

  const keys = [rooms.user(identity.userId)];
  socket.join(keys[0]);
  if (identity.doctorId) {
    keys.push(rooms.doctor(identity.doctorId));
    socket.join(rooms.doctor(identity.doctorId));
  }
  if (identity.role === 'staff' || identity.role === 'admin') socket.join(rooms.staff);

  scheduleExpiry(socket);
  keys.forEach(hub.markConnected);
  socket.on('disconnect', () => keys.forEach(hub.markDisconnected));

  chatChannel.register(socket);
  chatChannel.onConnected(socket);
}

module.exports = { attachRealtime };
