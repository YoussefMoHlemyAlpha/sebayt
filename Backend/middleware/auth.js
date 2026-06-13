const createError = require('http-errors');
const { getAdminIdFromToken } = require('../services/adminService');

// Express middleware that authenticates a request via the Bearer token and
// attaches the resolved admin id as req.adminId.
const requireAuth = (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.replace('Bearer ', '').trim();

    if (!token) {
      throw createError(401, 'Authentication token is required');
    }

    req.adminId = getAdminIdFromToken(token);

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = { requireAuth };
