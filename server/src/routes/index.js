const express = require('express');
const router = express.Router();
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const emailRoutes = require('./emailRoutes');
const otpRoutes = require('./otpRoutes');
const paymentRoutes = require('./paymentRoutes');
const driverRoutes = require('./driverRoutes');
const adminRoutes = require('./adminRoutes');
const bookingRoutes = require('./bookingRoutes');
const fileRoutes = require('./fileRoutes');
const adminController = require('../controllers/adminController');
const { getLiveness } = require('../controllers/healthController');

router.use('/health', healthRoutes);
router.get('/status', getLiveness);
router.use('/auth', authRoutes);
router.use('/email', emailRoutes);
router.use('/otp', otpRoutes);
router.use('/payment', paymentRoutes);
router.use('/drivers', driverRoutes);
router.use('/admin', adminRoutes);
router.use('/bookings', bookingRoutes);
router.use('/files', fileRoutes);
router.get('/pricing', adminController.getPricingHandler);

module.exports = router;
