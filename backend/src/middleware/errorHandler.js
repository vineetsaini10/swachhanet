const logger = require('../utils/logger');

const reply = (res, status, message) => res.status(status).json({ success: false, data: null, message });

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  logger.error(`${req.method} ${req.path} - ${err.message}`, { stack: err.stack });

  if (err.name === 'ValidationError') return reply(res, 400, err.message);
  if (err.name === 'CastError') return reply(res, 400, `Invalid ${err.path || 'value'}`);
  if (err.name === 'MulterError') {
    return reply(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'Image size exceeds 5MB' : err.message);
  }
  if (err.code === 11000) return reply(res, 409, 'Duplicate entry - resource already exists');

  const status = err.status || err.statusCode || 500;
  const hide = process.env.NODE_ENV === 'production' && status === 500;
  return reply(res, status, hide ? 'Internal server error' : err.message);
}

module.exports = errorHandler;
