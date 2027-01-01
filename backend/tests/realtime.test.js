const http = require('http');
const jwt = require('jsonwebtoken');
const { io: connect } = require('socket.io-client');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Ward = require('../src/models/Ward');
const { initSocket, emitRealtimeEvent } = require('../src/services/socketService');

describe('Live updates', () => {
  let server, io, url, wardId;
  const clients = [];

  const open = (token) => new Promise((resolve, reject) => {
    const socket = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    socket.seen = [];
    socket.onAny((event, data) => socket.seen.push([event, data]));
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
    clients.push(socket);
  });
  const signIn = async (role, n) => {
    const user = await User.create({ name: `${role} ${n}`, phone: `+91990000100${n}`, passwordHash: 'x', role, wardId, isVerified: true });
    return { user, socket: await open(jwt.sign({ userId: user._id, role }, env.JWT_SECRET)) };
  };

  beforeAll(async () => {
    server = http.createServer();
    io = initSocket(server);
    await new Promise(r => server.listen(0, r));
    url = `http://localhost:${server.address().port}`;
    const ward = await Ward.create({ name: 'Live ward', ulbCode: 'LIVE-1', city: 'Pune', state: 'Maharashtra' });
    wardId = ward._id;
  });
  afterAll(async () => {
    clients.forEach(c => c.disconnect());
    await new Promise(r => io.close(r));
  });

  test('refuses a connection without a valid token', async () => {
    await expect(open('nonsense')).rejects.toThrow('Invalid token');
  });

  test('ward reports reach staff once and never other citizens; notifications stay private', async () => {
    const staff = await signIn('authority', 1);
    const owner = await signIn('citizen', 2);
    const neighbour = await signIn('citizen', 3);
    const admin = await signIn('admin', 4);

    emitRealtimeEvent({ event: 'complaint.created', data: { address: 'Lane 4' }, wardId });
    emitRealtimeEvent({ event: 'complaint.status_changed', data: { status: 'resolved' }, wardId, userId: owner.user._id });
    emitRealtimeEvent({ event: 'notification.created', data: { title: 'Hi' }, userId: owner.user._id });
    await new Promise(r => setTimeout(r, 200));

    const names = s => s.socket.seen.map(([event]) => event);
    expect(names(staff)).toEqual(['complaint.created', 'complaint.status_changed']);
    expect(names(admin)).toEqual(['complaint.created', 'complaint.status_changed']);
    expect(names(owner)).toEqual(['complaint.status_changed', 'notification.created']);
    expect(names(neighbour)).toEqual([]);
  });
});
