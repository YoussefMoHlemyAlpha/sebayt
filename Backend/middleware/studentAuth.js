const createError = require('http-errors');
const jwt = require('jsonwebtoken');

const STUDENT_TOKEN_SECRET = process.env.STUDENT_TOKEN_SECRET || 'sebayt-student-dev-secret';

/**
 * Express middleware that authenticates a student request via Bearer token.
 * Expected JWT payload: { sub: studentMongoId, lmsId: lmsMongoId }.
 * Attaches req.studentId and req.lmsId on success.
 */
const requireStudentAuth = (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.replace('Bearer ', '').trim();

    if (!token) {
      throw createError(401, 'Student authentication token is required');
    }

    let payload;
    try {
      payload = jwt.verify(token, STUDENT_TOKEN_SECRET);
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw createError(401, 'Student authentication token has expired');
      }
      throw createError(401, 'Invalid student authentication token');
    }

    if (!payload.sub || !payload.lmsId) {
      throw createError(401, 'Invalid student token payload');
    }

    req.studentId = payload.sub;
    req.lmsId = String(payload.lmsId);

    return next();
  } catch (error) {
    return next(error);
  }
};

/**
 * Soft variant of requireStudentAuth: if a valid student token is present, attach
 * req.studentId + req.lmsId; otherwise continue as an anonymous visitor (never 401).
 * Used by public catalog/detail endpoints that personalise (buy-state) when the
 * visitor happens to be logged in.
 */
const optionalStudentAuth = (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.replace('Bearer ', '').trim();

    if (!token) {
      return next();
    }

    const payload = jwt.verify(token, STUDENT_TOKEN_SECRET);
    if (payload && payload.sub && payload.lmsId) {
      req.studentId = payload.sub;
      req.lmsId = String(payload.lmsId);
    }
  } catch (error) {
    // Invalid/expired token on a public route → treat as anonymous.
  }
  return next();
};

module.exports = { requireStudentAuth, optionalStudentAuth };
