const router = require('express').Router();
const { Notification } = require('../models/Notification');
const { authenticate } = require('../middleware/auth');
const { parsePaging } = require('../utils/wardScope');
const { ok } = require('../utils/response');

// GET /notifications
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { limit, skip } = parsePaging(req.query);

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip).limit(limit).lean(),
      Notification.countDocuments({ userId: req.user._id, isRead: false }),
    ]);

    const payload = { notifications, unread_count: unreadCount };
    return ok(res, payload, 'Notifications fetched');
  } catch (err) { next(err); }
});

// PUT /notifications/:id/read
router.put('/:id/read', authenticate, async (req, res, next) => {
  try {
    await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { isRead: true }
    );
    return ok(res, {}, 'Notification marked as read');
  } catch (err) { next(err); }
});

// PUT /notifications/read-all
router.put('/read-all', authenticate, async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user._id }, { isRead: true });
    return ok(res, {}, 'All notifications marked as read');
  } catch (err) { next(err); }
});

module.exports = router;
