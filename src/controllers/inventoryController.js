const {
  getStoreAInventory,
  findSkuInStoreB,
  syncStoreAToStoreB,
} = require("../services/inventoryService");

// ============================================================
// GET STORE A INVENTORY
// ============================================================
async function getStoreAInventoryController(req, res) {
  try {
    const inventory =
      await getStoreAInventory();

    res.json({
      message:
        "Store A inventory fetched successfully",

      inventory,
    });
  } catch (error) {
    console.error(
      "Store A inventory error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to fetch Store A inventory",

      error: error.message,
    });
  }
}

// ============================================================
// TEST SKU IN STORE B
// ============================================================
async function testStoreBSku(req, res) {
  try {
    // Temporary test SKU
    const sku = "PWT-PNK-S";

    const product =
      await findSkuInStoreB(sku);

    if (!product) {
      return res.status(404).json({
        message:
          "SKU not found in Store B",

        sku,
      });
    }

    res.json({
      message:
        "SKU found in Store B",

      sku,

      product,
    });
  } catch (error) {
    console.error(
      "Store B SKU error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to find SKU",

      error: error.message,
    });
  }
}

// ============================================================
// SYNC STORE A → STORE B
// ============================================================
async function syncStoreAToStoreBController(
  req,
  res
) {
  try {
    // Temporary test SKU
    const sku = "PWT-PNK-S";

    const result =
      await syncStoreAToStoreB(sku);

    res.json(result);
  } catch (error) {
    console.error(
      "Inventory sync error:",
      error
    );

    res.status(500).json({
      message:
        "Inventory sync failed",

      error: error.message,
    });
  }
}

// ============================================================
// EXPORT CONTROLLERS
// ============================================================
module.exports = {
  getStoreAInventoryController,
  testStoreBSku,
  syncStoreAToStoreBController,
};