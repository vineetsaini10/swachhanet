const request = require('supertest');
const app = require('../src/server');
const Complaint = require('../src/models/Complaint');
const { createUser, createWard } = require('./helpers');

const api = '/api/v1';

test('a resolved complaint cannot be reopened, and another ward cannot touch it', async () => {
  const ward = await createWard('Rules A', 74.5, 19.5);
  const other = await createWard('Rules B', 75.5, 20.5);
  const citizen = await createUser('citizen');
  const staff = await createUser('authority', { wardId: ward._id });
  const outsider = await createUser('authority', { wardId: other._id });
  const complaint = await Complaint.create({
    userId: citizen.user._id, wardId: ward._id, issueType: 'illegal_dumping',
    location: { type: 'Point', coordinates: [74.51, 19.51] },
  });
  const setStatus = (who, status) => request(app).put(`${api}/complaints/${complaint._id}/status`).set(who.auth).send({ status });

  expect((await setStatus(outsider, 'resolved')).status).toBe(404);
  expect((await setStatus(staff, 'resolved')).status).toBe(200);
  expect((await setStatus(staff, 'pending')).status).toBe(400);
});

test('the center map says so when live search is not configured', async () => {
  const citizen = await createUser('citizen');
  const res = await request(app).get(`${api}/map/centers?lat=18.5&lng=73.8`).set(citizen.auth);
  expect(res.status).toBe(200);
  expect(res.body.data).toEqual({ centers: [], isLive: false });
});
