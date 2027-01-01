require('dotenv').config();
const mongoose     = require('mongoose');
const bcrypt       = require('bcryptjs');

const User         = require('../models/User');
const Ward         = require('../models/Ward');
const Worker       = require('../models/Worker');
const Complaint    = require('../models/Complaint');
const Gamification = require('../models/Gamification');
const Hotspot      = require('../models/Hotspot');
const { TrainingModule, QuizAttempt, ModuleProgress } = require('../models/Training');
const Quiz         = require('../models/Quiz');
const { Notification }   = require('../models/Notification');
const logger       = require('../utils/logger');

async function seed() {
  // This script wipes every collection, so it must be asked for twice in production.
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to wipe a production database. Set ALLOW_DEMO_SEED=true if this is a demo.');
  }
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/eco-intellect';
  await mongoose.connect(uri);
  logger.info('Connected to MongoDB');

  // Clean existing data
  await Promise.all([
    User.deleteMany({}), Ward.deleteMany({}), Worker.deleteMany({}),
    Complaint.deleteMany({}), Gamification.deleteMany({}),
    Hotspot.deleteMany({}), TrainingModule.deleteMany({}),
    QuizAttempt.deleteMany({}), ModuleProgress.deleteMany({}),
    Notification.deleteMany({}), Quiz.deleteMany({}),
  ]);
  logger.info('Cleared existing data');

  // ── Wards ─────────────────────────────────────────────────────────────────
  const ward = await Ward.create({
    name: 'Ward 14 - Laxmi Road', ulbCode: 'PMC-14', city: 'Pune', state: 'Maharashtra',
    boundary: {
      type: 'Polygon',
      coordinates: [[
        [73.8480, 18.5260],
        [73.8660, 18.5260],
        [73.8660, 18.5140],
        [73.8480, 18.5140],
        [73.8480, 18.5260],
      ]],
    },
  });
  const ward2 = await Ward.create({
    name: 'Ward 7 - Nagar Road', ulbCode: 'PMC-07', city: 'Pune', state: 'Maharashtra',
    boundary: {
      type: 'Polygon',
      coordinates: [[
        [73.8560, 18.5320],
        [73.8780, 18.5320],
        [73.8780, 18.5180],
        [73.8560, 18.5180],
        [73.8560, 18.5320],
      ]],
    },
  });
  logger.info('Wards seeded');

  // ── Users ─────────────────────────────────────────────────────────────────
  const citizenHash   = await bcrypt.hash('citizen123', 12);
  const authorityHash = await bcrypt.hash('authority123', 12);

  const citizen = await User.create({
    name: 'Rahul Kumar', phone: '+919876543210', email: 'rahul@example.com',
    passwordHash: citizenHash, role: 'citizen', wardId: ward._id, isVerified: true,
    location: { type: 'Point', coordinates: [73.8567, 18.5204] },
  });

  const authority = await User.create({
    name: 'Sneha Gupta', phone: '+919876543211', email: 'sneha@example.com',
    passwordHash: authorityHash, role: 'authority', wardId: ward._id, isVerified: true,
  });

  const citizen2 = await User.create({
    name: 'Priya Shah', phone: '+919876543212', email: 'priya@example.com',
    passwordHash: citizenHash, role: 'citizen', wardId: ward._id, isVerified: true,
  });

  logger.info('Users seeded');

  // ── Workers ───────────────────────────────────────────────────────────────
  const workers = await Worker.insertMany([
    { name: 'Suresh Mane',   phone: '+919876543300', zone: 'Zone A', wardId: ward._id,  status: 'available', currentLocation: { type: 'Point', coordinates: [73.852, 18.521] } },
    { name: 'Priya Kamble',  phone: '+919876543301', zone: 'Zone B', wardId: ward._id,  status: 'busy',      currentLocation: { type: 'Point', coordinates: [73.858, 18.519] } },
    { name: 'Rajan Desai',   phone: '+919876543302', zone: 'Zone C', wardId: ward2._id, status: 'break',     currentLocation: { type: 'Point', coordinates: [73.862, 18.524] } },
  ]);
  logger.info('Workers seeded');

  // ── Complaints ────────────────────────────────────────────────────────────
  // Two dense areas about 800 m apart (so hotspot detection finds two clusters)
  // plus scattered reports, spread over the last week. Fixed values, so every
  // seed gives the same demo.
  const HOUR = 3600 * 1000;
  const areas = [
    { address: 'Laxmi Road, Pune, Maharashtra',  lat: 18.5210, lng: 73.8575, count: 11, types: ['illegal_dumping', 'burning_waste', 'overflowing_bin'] },
    { address: 'Tilak Road, Pune, Maharashtra',  lat: 18.5160, lng: 73.8512, count: 7,  types: ['full_dustbin', 'missed_collection', 'overflowing_bin'] },
  ];
  const scattered = [
    [18.5250, 73.8500], [18.5152, 73.8648], [18.5246, 73.8649], [18.5201, 73.8489], [18.5255, 73.8570], [18.5150, 73.8580],
  ];
  const PRIORITY = { burning_waste: 3, illegal_dumping: 3, full_dustbin: 2, overflowing_bin: 2, missed_collection: 1 };
  const WASTE = { burning_waste: 'plastic', illegal_dumping: 'dry', full_dustbin: 'wet', overflowing_bin: 'plastic', missed_collection: 'wet' };
  const STATUSES = ['pending', 'in_progress', 'pending', 'assigned', 'pending', 'resolved'];

  const places = [
    ...areas.flatMap(a => Array.from({ length: a.count }, (_, i) => ({
      address: a.address,
      // small spiral around the centre, within about 150 m
      lat: a.lat + Math.sin(i * 2.4) * 0.00012 * i,
      lng: a.lng + Math.cos(i * 2.4) * 0.00012 * i,
      issueType: a.types[i % a.types.length],
    }))),
    ...scattered.map(([lat, lng], i) => ({
      address: 'Shivajinagar, Pune, Maharashtra', lat, lng,
      issueType: ['missed_collection', 'full_dustbin', 'illegal_dumping'][i % 3],
    })),
  ];

  const now = Date.now();
  await Complaint.insertMany(places.map((p, i) => {
    const createdAt = new Date(now - (i * 6 + 2) * HOUR);
    const status = STATUSES[i % STATUSES.length];
    return {
      userId:    i % 3 === 0 ? citizen2._id : citizen._id,
      wardId:    ward._id,
      issueType: p.issueType,
      status,
      priority:  PRIORITY[p.issueType],
      location:  { type: 'Point', coordinates: [p.lng, p.lat] },
      address:   p.address,
      description: 'Sample report created by the demo seed.',
      createdAt,
      resolvedAt: status === 'resolved' ? new Date(Math.min(now, createdAt.getTime() + 20 * HOUR)) : undefined,
      aiResult: { wasteType: WASTE[p.issueType], confidence: 0.9, modelVersion: 'demo-seed', processedAt: createdAt },
    };
  }));
  logger.info('Complaints seeded');

  // ── Gamification ──────────────────────────────────────────────────────────
  await Gamification.create({
    userId: citizen._id, totalPoints: 640, level: 4,
    badges: ['first_report', 'eco_learner', 'streak_7'],
    reportsCount: 3, quizzesPassed: 2, streakDays: 7,
  });
  await Gamification.create({
    userId: citizen2._id, totalPoints: 210, level: 2,
    badges: ['first_report'], reportsCount: 2, quizzesPassed: 1, streakDays: 2,
  });
  logger.info('Gamification seeded');

  // Hotspots are not seeded: the app detects them from the complaints above.

  // ── Training Modules ──────────────────────────────────────────────────────
  await TrainingModule.insertMany([
    {
      title: 'Waste Segregation Basics',
      category: 'segregation',
      contentType: 'video',
      contentUrl: 'https://www.youtube.com/watch?v=1pG0e8D6Wm0',
      pointsReward: 30,
      durationMins: 5,
      sortOrder: 0,
      description: 'Learn the 3-bin system for effective waste separation at source.',
    },
    {
      title: 'Home Composting Guide',
      category: 'composting',
      contentType: 'article',
      contentUrl: 'https://swachhbharatmission.gov.in',
      pointsReward: 25,
      durationMins: 8,
      sortOrder: 1,
      description: 'Turn kitchen waste into rich compost in 3 simple steps.',
    },
    {
      title: 'Plastic Recycling Quiz',
      category: 'recycling',
      contentType: 'quiz',
      pointsReward: 100,
      durationMins: 3,
      sortOrder: 2,
      description: 'Test your knowledge on plastic recycling categories and codes.',
      quizQuestions: [
        {
          question: 'Which bin should you use for clean plastic bottles?',
          options: ['Wet bin', 'Dry/Recyclable bin', 'Hazardous bin', 'Do not dispose'],
          answerIndex: 1,
        },
        {
          question: 'What should you do before recycling food containers?',
          options: ['Leave food residue', 'Rinse and dry the container', 'Burn it', 'Crush and bury it'],
          answerIndex: 1,
        },
        {
          question: 'Which item is generally not recyclable in home collection?',
          options: ['Newspaper', 'Glass bottle', 'Used battery', 'Cardboard box'],
          answerIndex: 2,
        },
      ],
    },
    {
      title: 'E-Waste Disposal Rules',
      category: 'awareness',
      contentType: 'infographic',
      contentUrl: 'https://cpcb.nic.in/e-waste',
      pointsReward: 20,
      durationMins: 4,
      sortOrder: 3,
      description: 'Understand how to safely dispose of electronics and batteries.',
    },
    {
      title: 'Dry Waste and Recycling',
      category: 'recycling',
      contentType: 'video',
      contentUrl: 'https://www.youtube.com/watch?v=sQkHf4lkrxQ',
      pointsReward: 30,
      durationMins: 6,
      sortOrder: 4,
      description: 'Complete guide to sorting paper, glass, metal, and plastic.',
    },
    {
      title: 'Wet Waste to Compost Quiz',
      category: 'composting',
      contentType: 'quiz',
      pointsReward: 90,
      durationMins: 4,
      sortOrder: 5,
      description: 'Test your understanding of home composting methods.',
      quizQuestions: [
        {
          question: 'Which material is best for balancing wet kitchen waste in compost?',
          options: ['Dry leaves', 'Plastic wrappers', 'Glass pieces', 'Aluminium foil'],
          answerIndex: 0,
        },
        {
          question: 'How often should compost be turned for aeration?',
          options: ['Never', 'Once every 1-2 days', 'Once every 2-3 weeks', 'Every month'],
          answerIndex: 1,
        },
        {
          question: 'Which waste should NOT go into home compost?',
          options: ['Fruit peels', 'Tea leaves', 'Cooked oily food in excess', 'Vegetable scraps'],
          answerIndex: 2,
        },
      ],
    },
    {
      title: 'Community Cleanliness Awareness',
      category: 'awareness',
      contentType: 'article',
      contentUrl: 'https://www.mygov.in/campaigns/swachh-bharat',
      pointsReward: 20,
      durationMins: 5,
      sortOrder: 6,
      description: 'Best practices for maintaining cleaner streets and public spaces.',
    },
    {
      title: 'Segregation Master Quiz',
      category: 'segregation',
      contentType: 'quiz',
      pointsReward: 120,
      durationMins: 5,
      sortOrder: 7,
      description: 'Advanced segregation scenarios for daily household waste.',
      quizQuestions: [
        {
          question: 'Milk packets after rinsing should be disposed in which bin?',
          options: ['Wet bin', 'Dry bin', 'Hazardous bin', 'Sanitary bin'],
          answerIndex: 1,
        },
        {
          question: 'Broken CFL bulbs should be disposed as:',
          options: ['Regular dry waste', 'Wet waste', 'Hazardous/e-waste', 'Compost'],
          answerIndex: 2,
        },
        {
          question: 'Used tissue paper is generally categorized as:',
          options: ['Wet waste', 'Dry recyclable waste', 'E-waste', 'Metal scrap'],
          answerIndex: 0,
        },
      ],
    },
  ]);
  logger.info('Training modules seeded');

  // ── Sample Notifications ──────────────────────────────────────────────────
  await Notification.insertMany([
    { userId: citizen._id, title: 'Complaint Resolved!', body: 'Your missed collection complaint on MG Road has been resolved.', type: 'complaint_update', isRead: false },
    { userId: citizen._id, title: 'Tip: Segregate your waste', body: 'Did you know proper waste segregation reduces landfill waste by 60%?', type: 'awareness', isRead: true },
    { userId: citizen._id, title: '🏆 Badge Earned!', body: 'You earned the "7-Day Streak" badge. Keep it up!', type: 'reward', isRead: false },
  ]);
  logger.info('Notifications seeded');

  logger.info('\n✅ Seed complete!');
  logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  logger.info('Demo credentials:');
  logger.info('  Citizen:   +919876543210 / citizen123');
  logger.info('  Authority: +919876543211 / authority123');
  logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  await mongoose.disconnect();
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
