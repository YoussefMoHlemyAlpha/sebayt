const createError = require('http-errors');
const express = require('express');
const path = require('path');
const logger = require('morgan');

const apiRouter = require('./routes/index');

const app = express();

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
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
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
  res.status(err.status || 500);
  res.json({
    success: false,
    message: err.message || 'Internal server error',
    // Surface structured validation details (e.g. course publish checks) to clients.
    ...(err.checks ? { checks: err.checks } : {}),
    // Surface reference-guard usage (e.g. media delete blocked by course sections).
    ...(err.usage ? { usage: err.usage } : {}),
    error: req.app.get('env') === 'development' ? err : undefined
  });
});

module.exports = app;
