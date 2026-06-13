const express = require('express');
const router = express.Router();
const {
  signupAdminAccount,
  signinAdmin,
  getAdminSession
} = require('../services/adminService');

router.post('/signup', async (req, res, next) => {
  try {
    const result = await signupAdminAccount(req.body);

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
});

router.post('/signin', async (req, res, next) => {
  try {
    const result = await signinAdmin(req.body);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
});

router.get('/me', async (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const token = authorization.replace('Bearer ', '');
    const result = await getAdminSession(token);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
