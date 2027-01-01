const jwt = require('jsonwebtoken');
const User = require('../src/models/User');
const Ward = require('../src/models/Ward');

const square = (lng, lat, size = 0.02) => ({
  type: 'Polygon',
  coordinates: [[[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]],
});

const createWard = (name, lng, lat) =>
  Ward.create({ name, ulbCode: name, city: 'Pune', state: 'Maharashtra', boundary: square(lng, lat) });

let phone = 9000000000;
async function createUser(role, extra = {}) {
  phone += 1;
  const user = await User.create({
    name: `${role} user`, phone: `+91${phone}`, passwordHash: 'x', role, isVerified: true, ...extra,
  });
  const token = jwt.sign({ userId: user._id, role }, process.env.JWT_SECRET);
  return { user, auth: { Authorization: `Bearer ${token}` } };
}

module.exports = { createUser, createWard };
