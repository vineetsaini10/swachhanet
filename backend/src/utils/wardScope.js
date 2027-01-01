const mongoose = require('mongoose');

/**
 * Decides which ward a request may read. One copy, used by every route, so the
 * access rule cannot drift between files.
 *  - authority: locked to their own ward, refused until one is assigned
 *  - admin: any ward, or all
 *  - anyone else: their own ward only
 */
function resolveWardScope(user, requestedWardId) {
  if (requestedWardId && !mongoose.isValidObjectId(requestedWardId)) {
    return { error: { status: 400, message: 'Invalid ward_id' } };
  }
  if (user.role === 'admin') return { wardId: requestedWardId || undefined };

  const ownWardId = user.wardId ? String(user.wardId) : undefined;
  if (user.role === 'authority' && !ownWardId) {
    return { error: { status: 403, message: 'Authority account is not assigned to a ward.' } };
  }
  if (ownWardId && requestedWardId && String(requestedWardId) !== ownWardId) {
    return {
      error: {
        status: 403,
        message: user.role === 'authority'
          ? 'Authority users can only access their assigned ward'
          : 'You can only access your own ward',
      },
    };
  }
  return { wardId: ownWardId || requestedWardId || undefined };
}

/** Parses page/limit safely so a client cannot ask for the whole collection. */
function parsePaging(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

module.exports = { resolveWardScope, parsePaging };
