const express = require('express');
const router = express.Router();
const webhookController = require('../controllers/webhookController');

/**
 * Endpoint nhận Webhook từ SePay
 */
router.post('/sepay', webhookController.handlePaymentWebhook);

module.exports = router;
