const ioClient = require('socket.io-client/dist/socket.io.js');
const API_CONFIG = require('../config');

const SOCKET_URL = API_CONFIG.BASE_URL; // expects http://host:3001

const socket = ioClient(SOCKET_URL, {
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: 5,
});

function connectSocket(userId) {
  if (!userId) return;
  if (!socket.connected) socket.connect();
  socket.emit('join', String(userId));
}

function disconnectSocket(userId) {
  try {
    socket.emit('leave', String(userId));
  } catch (e) {}
  try {
    socket.disconnect();
  } catch (e) {}
}

module.exports = socket;
module.exports.connectSocket = connectSocket;
module.exports.disconnectSocket = disconnectSocket;
