const express = require("express");

const {
  getStoreAInventoryController,
  testStoreBSku,
  syncStoreAToStoreBController,
} = require("../controllers/inventoryController");

const router = express.Router();

// ============================================================
// GET STORE A INVENTORY
// ============================================================
router.get(
  "/store-a-inventory",
  getStoreAInventoryController
);

// ============================================================
// TEST SKU IN STORE B
// ============================================================
router.get(
  "/test-store-b-sku",
  testStoreBSku
);

// ============================================================
// SYNC STORE A → STORE B
// ============================================================
router.get(
  "/sync-store-a-to-b",
  syncStoreAToStoreBController
);

module.exports = router;