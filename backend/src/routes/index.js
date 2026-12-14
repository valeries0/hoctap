const express = require('express');
const auth = require('./auth');
const admin = require('./admin');
const classes = require('./classes');

const router = express.Router();

router.use(auth);
router.use(admin);
router.use(classes);

module.exports = router;
