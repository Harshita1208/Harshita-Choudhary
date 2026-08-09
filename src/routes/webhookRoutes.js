const express = require("express");

const {
  inventoryUpdateWebhook,
  inventoryUpdateWebhookB,
} = require("../controllers/webhookController");

const router = express.Router();

// ============================================================
// STORE A → STORE B WEBHOOK
// ============================================================
router.post(
  "/inventory-update",
  inventoryUpdateWebhook
);

// ============================================================
// STORE B → STORE A WEBHOOK
// ============================================================
router.post(
  "/inventory-update-b",
  inventoryUpdateWebhookB
);

module.exports = router;