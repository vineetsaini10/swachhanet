jest.mock('../src/jobs/aiQueue', () => ({ queueAIClassification: jest.fn() }));
const request = require('supertest');
const app = require('../src/server');
const Complaint = require('../src/models/Complaint');
const Gamification = require('../src/models/Gamification');
const Worker = require('../src/models/Worker');
const { csvCell } = require('../src/utils/csv');
const { nextStreak } = require('../src/services/gamificationService');
const { getDisposalAdvice } = require('../src/config/disposalGuide');
const { createUser, createWard } = require('./helpers');

const api = '/api/v1';
const at = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });

describe('Complaint to resolution', () => {
  let ward; let citizen; let officer; let near; let far;

  beforeAll(async () => {
    ward = await createWard('Ward 14', 73.84, 18.51);
    citizen = await createUser('citizen');
    officer = await createUser('authority', { wardId: ward._id });
    far = await Worker.create({ name: 'Far', wardId: ward._id, currentLocation: at(73.859, 18.529) });
    near = await Worker.create({ name: 'Near', wardId: ward._id, currentLocation: at(73.851, 18.521) });
  });

  const report = () => request(app).post(`${api}/complaints`).set(citizen.auth)
    .field('issue_type', 'illegal_dumping').field('lat', '18.5205').field('lng', '73.8505');
  const setStatus = (id, status) => request(app).put(`${api}/complaints/${id}/status`).set(officer.auth).send({ status });

  test('finds the ward from GPS, assigns the nearest worker, and frees them when resolved', async () => {
    const created = await report();
    expect(created.status).toBe(201);
    const id = created.body.data.complaint._id;
    expect(created.body.data.complaint.wardId).toBe(String(ward._id));

    const assigned = await request(app).patch(`${api}/workforce/assign`).set(officer.auth).send({ complaint_id: id });
    expect(assigned.body.data.worker.name).toBe('Near');
    expect(await Worker.findById(near._id).lean()).toMatchObject({ status: 'busy' });

    expect((await setStatus(id, 'resolved')).status).toBe(200);
    const worker = await Worker.findById(near._id).lean();
    expect(worker).toMatchObject({ status: 'available', tasksCompleted: 1, assignedTasks: [] });
    expect((await Complaint.findById(id)).assignments[0].status).toBe('completed');

    // 50 for the report, 20 when it is resolved, and not again on a repeat click
    await setStatus(id, 'resolved');
    expect((await Gamification.findOne({ userId: citizen.user._id })).totalPoints).toBe(70);
    expect((await Worker.findById(near._id)).tasksCompleted).toBe(1);
  });

  test('reassigning frees the first worker without counting the task as done', async () => {
    const id = (await report()).body.data.complaint._id;
    const assign = worker => request(app).post(`${api}/complaints/${id}/assign`).set(officer.auth).send({ worker_id: worker._id });
    expect((await assign(near)).status).toBe(201);
    expect((await assign(far)).status).toBe(201);
    expect(await Worker.findById(near._id).lean()).toMatchObject({ status: 'available', tasksCompleted: 1 });
    expect((await Worker.findById(far._id)).status).toBe('busy');
    await setStatus(id, 'rejected');
    expect((await Worker.findById(far._id)).status).toBe('available');
    expect((await assign(near)).status).toBe(404); // closed complaints stay closed
  });

  test('one upvote per user, even when clicked many times at once', async () => {
    const id = (await report()).body.data.complaint._id;
    const other = await createUser('citizen');
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      request(app).post(`${api}/complaints/${id}/upvote`).set(other.auth)));
    expect(results.filter(r => r.status === 200)).toHaveLength(1);
    expect((await Complaint.findById(id)).upvotes).toBe(1);
  });

  test('rejects bad input with 400 instead of 500', async () => {
    const post = fields => {
      const r = request(app).post(`${api}/complaints`).set(citizen.auth);
      Object.entries(fields).forEach(([k, v]) => r.field(k, v));
      return r;
    };
    expect((await post({ issue_type: 'nonsense', lat: '18', lng: '73' })).status).toBe(400);
    expect((await post({ issue_type: 'other', lat: '999', lng: '73' })).status).toBe(400);
    const file = await request(app).post(`${api}/complaints`).set(citizen.auth)
      .field('issue_type', 'other').field('lat', '18').field('lng', '73')
      .attach('image', Buffer.from('<script>'), { filename: 'x.html', contentType: 'text/html' });
    expect(file.status).toBe(400);
    expect((await request(app).get(`${api}/complaints?limit=100000`).set(citizen.auth)).body.data.meta.limit).toBe(100);
    expect((await request(app).get(`${api}/wards/not-an-id`).set(citizen.auth)).status).toBe(400);
  });

  test('dashboard totals match the data', async () => {
    const w = await createWard('Dash', 73.7, 18.6);
    const o = await createUser('authority', { wardId: w._id });
    const hour = 3600000;
    const base = { wardId: w._id, issueType: 'other', location: at(73.71, 18.61) };
    await Complaint.insertMany([
      { ...base, status: 'resolved', createdAt: new Date(Date.now() - 5 * hour), resolvedAt: new Date(Date.now() - hour) },
      { ...base, status: 'resolved', createdAt: new Date(Date.now() - 240 * hour), resolvedAt: new Date(Date.now() - 232 * hour) },
      { ...base, status: 'pending', priority: 3 },
      { ...base, status: 'in_progress' },
    ]);
    const res = await request(app).get(`${api}/reports/dashboard`).set(o.auth);
    expect(res.body.data.summary).toEqual({
      urgent_open: 1, in_progress: 1, resolved_today: 1, new_complaints: 3, resolution_rate: 50, avg_resolution_hours: 6,
    });
  });
});

describe('Helpers', () => {
  test('CSV cells are quoted and cannot start a formula', () => {
    expect(csvCell('Laxmi Road, "Pune"')).toBe('"Laxmi Road, ""Pune"""');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell(-73.5)).toBe('-73.5');
    expect(csvCell(null)).toBe('');
  });

  test('streak follows calendar days in India', () => {
    const now = new Date('2026-04-04T20:00:00Z'); // 5 April, 1:30 AM IST
    expect(nextStreak(null, now)).toBe(1);
    expect(nextStreak({ streakDays: 3, lastActive: '2026-04-04T19:00:00Z' }, now)).toBe(3);
    expect(nextStreak({ streakDays: 3, lastActive: '2026-04-04T10:00:00Z' }, now)).toBe(4);
    expect(nextStreak({ streakDays: 3, lastActive: '2026-04-01T10:00:00Z' }, now)).toBe(1);
  });

  test('every classifier category has disposal advice', () => {
    for (const type of ['wet', 'dry', 'plastic', 'hazardous']) expect(getDisposalAdvice(type).steps.length).toBeGreaterThan(0);
    expect(getDisposalAdvice('unknown')).toBeNull();
  });
});
