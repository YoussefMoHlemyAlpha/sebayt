const createError = require('http-errors');
const express = require('express');
const path = require('path');
const logger = require('morgan');

const apiRouter = require('./routes/index');

const app = express();
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '50mb';

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', process.env.CLIENT_ORIGIN || '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  return next();
});

app.use(logger('dev'));
// Several admin image controls currently submit local images as base64 data
// URLs inside JSON (course thumbnails, categories, instructors, certificate
// backgrounds). Express defaults JSON bodies to about 100 KB, which rejects
// normal images before the route handler runs. Keep the cap configurable while
// allowing those existing upload flows to work.
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(express.urlencoded({ extended: false, limit: JSON_BODY_LIMIT }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api', apiRouter);

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'SEBAYT backend REST API',
    api: '/api'
  });
});

app.use((req, res, next) => {
  next(createError(404));
});

app.use((err, req, res, _next) => {
  const payloadTooLarge =
    err.status === 413 ||
    err.statusCode === 413 ||
    err.type === 'entity.too.large';
  const status = payloadTooLarge ? 413 : (err.status || 500);
  const message = payloadTooLarge
    ? `Upload payload is too large. The current request limit is ${JSON_BODY_LIMIT}.`
    : (err.message || 'Internal server error');

  res.status(status);
  res.json({
    success: false,
    message,
    // Surface structured validation details (e.g. course publish checks) to clients.
    ...(err.checks ? { checks: err.checks } : {}),
    // Surface reference-guard usage (e.g. media delete blocked by course sections).
    ...(err.usage ? { usage: err.usage } : {}),
    error: req.app.get('env') === 'development' ? err : undefined
  });
});

module.exports = app;
