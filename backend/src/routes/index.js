const express = require('express');
const auth = require('./auth');
const admin = require('./admin');
const classes = require('./classes');
const attendance = require('./attendance');
const grades = require('./grades');
const notifications = require('./notifications');
const reports = require('./reports');
const overview = require('./overview');

const router = express.Router();

router.use(auth);
router.use(require('./exams'));
router.use(require('./progress'));
router.use(require('./finance'));
router.use(require('./learning'));
router.use(require('./feedback'));
router.use(require('./organization'));
router.use(admin);
router.use(classes);
router.use(attendance);
router.use(grades);
router.use(notifications);
router.use(reports);
router.use(overview);

module.exports = router;
