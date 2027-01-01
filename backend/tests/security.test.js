jest.mock('../src/jobs/aiQueue', () => ({ queueAIClassification: jest.fn() }));
const request = require('supertest');
const app = require('../src/server');
const User = require('../src/models/User');
const Worker = require('../src/models/Worker');
const { createUser, createWard } = require('./helpers');

const api = '/api/v1';
const signup = { name: 'Asha Rao', phone: '9811111111', password: 'password123' };

describe('Access control', () => {
  test('sign-up ignores a role sent by the client', async () => {
    const res = await request(app).post(`${api}/auth/register`).send({ ...signup, role: 'admin' });
    expect(res.status).toBe(201);
    expect((await User.findOne({ phone: '+919811111111' })).role).toBe('citizen');
  });

  test('only an admin can create staff accounts', async () => {
    const citizen = await createUser('citizen');
    const admin = await createUser('admin');
    const staff = { name: 'Ward Officer', phone: '9822222222', password: 'password123', role: 'authority', wardId: '507f1f77bcf86cd799439011' };
    expect((await request(app).post(`${api}/auth/staff`).set(citizen.auth).send(staff)).status).toBe(403);
    expect((await request(app).post(`${api}/auth/staff`).set(admin.auth).send(staff)).status).toBe(201);
    expect((await request(app).post(`${api}/auth/staff`).set(admin.auth).send({ ...staff, phone: '9822222223', role: 'admin' })).status).toBe(400);
    expect((await request(app).post(`${api}/auth/staff`).set(admin.auth).send({ ...staff, phone: '9822222224', wardId: undefined })).status).toBe(400);
  });

  test('OTP is never returned for an account that is already verified', async () => {
    const { user } = await createUser('authority');
    const res = await request(app).post(`${api}/auth/otp/send`).send({ phone: user.phone });
    expect(res.status).toBe(200);
    expect(res.body.data.otp).toBeUndefined();
  });

  test('OTP locks after three wrong attempts, even for the right code', async () => {
    const reg = await request(app).post(`${api}/auth/register`).send({ ...signup, phone: '9833333333' });
    const verify = otp => request(app).post(`${api}/auth/otp/verify`).send({ phone: '9833333333', otp });
    for (let i = 0; i < 3; i += 1) expect((await verify('000000')).status).toBe(400);
    const locked = await verify(reg.body.data.otp);
    expect(locked.status).toBe(400);
    expect(locked.body.data?.accessToken).toBeUndefined();
  });

  test('refresh token rotates and the old one stops working', async () => {
    const reg = await request(app).post(`${api}/auth/register`).send({ ...signup, phone: '9844444444' });
    const login = await request(app).post(`${api}/auth/otp/verify`).send({ phone: '9844444444', otp: reg.body.data.otp });
    const { refreshToken } = login.body.data;
    const refresh = () => request(app).post(`${api}/auth/refresh`).send({ refreshToken });
    const first = await refresh(); // within the same second as sign-in
    expect(first.status).toBe(200);
    expect(first.body.data.refreshToken).not.toBe(refreshToken);
    expect((await refresh()).status).toBe(401);
  });

  test('citizens cannot award themselves points, move workers or read staff maps', async () => {
    const { auth } = await createUser('citizen');
    const worker = await Worker.create({ name: 'Suresh' });
    expect((await request(app).post(`${api}/gamification/update`).set(auth).send({ points: 99999 })).status).toBe(404);
    expect((await request(app).patch(`${api}/workforce/${worker._id}/location`).set(auth).send({ lat: 1, lng: 1 })).status).toBe(403);
    expect((await request(app).get(`${api}/ai/heatmap`).set(auth)).status).toBe(403);
  });

  test('model endpoints need a signed-in user', async () => {
    expect((await request(app).post(`${api}/ai/predict-waste`)).status).toBe(401);
    expect((await request(app).post(`${api}/ai/detect-hotspot`).send({ coordinates: [{ lat: 1, long: 1 }] })).status).toBe(401);
  });

  test('authority users see only their own ward', async () => {
    const [a, b] = await Promise.all([createWard('A', 73.8, 18.5), createWard('B', 73.9, 18.5)]);
    const officer = await createUser('authority', { wardId: a._id });
    for (const path of ['complaints', 'workers', 'workforce', 'reports/dashboard', 'ai/heatmap', 'map/bins']) {
      const res = await request(app).get(`${api}/${path}`).query({ ward_id: String(b._id) }).set(officer.auth);
      expect([path, res.status]).toEqual([path, 403]);
    }
  });
});
