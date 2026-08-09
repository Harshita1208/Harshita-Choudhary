const crypto = require("crypto");
const { shopifyGraphQL } = require("../shopify");

// ============================================================
// GET SKU FROM INVENTORY ITEM
// ============================================================
// We receive InventoryItem ID from Shopify webhook.
// This function finds the SKU for that inventory item.
// ============================================================
async function getSkuFromInventoryItem(store, inventoryItemId) {
  const inventoryItemGid =
    `gid://shopify/InventoryItem/${inventoryItemId}`;

  const query = `
    query GetInventoryItem($id: ID!) {
      inventoryItem(id: $id) {
        id
        sku
      }
    }
  `;

  const result = await shopifyGraphQL(
    store,
    query,
    {
      id: inventoryItemGid,
    }
  );

  return result?.inventoryItem?.sku || null;
}

// ============================================================
// FIND PRODUCT VARIANT BY SKU
// ============================================================
// Search a store using SKU.
// ============================================================
async function findVariantBySku(store, sku) {
  const query = `
    query GetProductBySKU($query: String!) {
      productVariants(
        first: 1
        query: $query
      ) {
        nodes {
          id
          sku

          inventoryItem {
            id

            inventoryLevels(first: 10) {
              nodes {
                location {
                  id
                  name
                }

                quantities(names: ["available"]) {
                  name
                  quantity
                }
              }
            }
          }
        }
      }
    }
  `;

  const result = await shopifyGraphQL(
    store,
    query,
    {
      query: `sku:${sku}`,
    }
  );

  return (
    result?.productVariants?.nodes?.[0] ||
    null
  );
}

// ============================================================
// UPDATE INVENTORY
// ============================================================
// Update inventory quantity in the selected store.
// ============================================================
async function updateInventory(
  store,
  inventoryItemId,
  locationId,
  newQuantity,
  oldQuantity
) {
  const idempotencyKey =
    crypto.randomUUID();

  const mutation = `
    mutation SetInventory(
      $input: InventorySetQuantitiesInput!
    ) {
      inventorySetQuantities(
        input: $input
      )
      @idempotent(
        key: "${idempotencyKey}"
      ) {

        inventoryAdjustmentGroup {
          createdAt
          reason

          changes {
            name
            delta
          }
        }

        userErrors {
          field
          message
        }
      }
    }
  `;

  const variables = {
    input: {
      name: "available",
      reason: "correction",

      quantities: [
        {
          inventoryItemId,
          locationId,
          quantity: newQuantity,
          changeFromQuantity: oldQuantity,
        },
      ],
    },
  };

  const result =
    await shopifyGraphQL(
      store,
      mutation,
      variables
    );

  // Shopify user errors check
  const userErrors =
    result?.inventorySetQuantities
      ?.userErrors || [];

  if (userErrors.length > 0) {
    throw new Error(
      userErrors
        .map((error) => error.message)
        .join(", ")
    );
  }

  return result;
}

// ============================================================
// STORE A → STORE B WEBHOOK SYNC
// ============================================================
// When Store A inventory changes:
// 1. Shopify sends webhook
// 2. Get SKU from Store A
// 3. Find same SKU in Store B
// 4. Find Store B inventory location
// 5. Update Store B quantity
// ============================================================
async function syncStoreAToStoreBWebhook(
  webhookData
) {
  const inventoryItemId =
    webhookData.inventory_item_id;

  const locationId =
    webhookData.location_id;

  const available =
    webhookData.available;

  // ----------------------------------------------------------
  // Validate webhook data
  // ----------------------------------------------------------
  if (
    !inventoryItemId ||
    !locationId ||
    available === undefined
  ) {
    throw new Error(
      "Invalid webhook data"
    );
  }

  // ----------------------------------------------------------
  // Get SKU from Store A
  // ----------------------------------------------------------
  const sku =
    await getSkuFromInventoryItem(
      "A",
      inventoryItemId
    );

  if (!sku) {
    throw new Error(
      `SKU not found in Store A for InventoryItem ${inventoryItemId}`
    );
  }

  console.log(
    "Store A SKU:",
    sku
  );

  // ----------------------------------------------------------
  // Find same SKU in Store B
  // ----------------------------------------------------------
  const storeBVariant =
    await findVariantBySku(
      "B",
      sku
    );

  if (!storeBVariant) {
    throw new Error(
      `SKU ${sku} not found in Store B`
    );
  }

  // ----------------------------------------------------------
  // Get Store B inventory levels
  // ----------------------------------------------------------
  const storeBLevels =
    storeBVariant
      ?.inventoryItem
      ?.inventoryLevels
      ?.nodes || [];

  if (storeBLevels.length === 0) {
    throw new Error(
      `Inventory location not found for SKU ${sku} in Store B`
    );
  }

  // ----------------------------------------------------------
  // For now use first Store B location
  // ----------------------------------------------------------
  const storeBLevel =
    storeBLevels[0];

  const storeBLocationId =
    storeBLevel.location.id;

  const storeBOldQuantity =
    storeBLevel
      ?.quantities
      ?.find(
        (item) =>
          item.name === "available"
      )
      ?.quantity ?? 0;

  // ----------------------------------------------------------
  // Check if already same
  // ----------------------------------------------------------
  if (
    storeBOldQuantity ===
    available
  ) {
    return {
      message:
        "Store B inventory already in sync",

      sku,

      storeAQuantity:
        available,

      storeBQuantity:
        storeBOldQuantity,

      status:
        "ALREADY_IN_SYNC",
    };
  }

  // ----------------------------------------------------------
  // Update Store B
  // ----------------------------------------------------------
  const result =
    await updateInventory(
      "B",

      storeBVariant
        .inventoryItem
        .id,

      storeBLocationId,

      available,

      storeBOldQuantity
    );

  return {
    message:
      "Store A → Store B inventory synced successfully",

    sku,

    storeAQuantity:
      available,

    storeBOldQuantity,

    storeBNewQuantity:
      available,

    status:
      "UPDATED",

    result,
  };
}

// ============================================================
// STORE B → STORE A WEBHOOK SYNC
// ============================================================
// When Store B inventory changes:
// 1. Shopify sends webhook
// 2. Get SKU from Store B
// 3. Find same SKU in Store A
// 4. Find Store A inventory location
// 5. Update Store A quantity
// ============================================================
async function syncStoreBToStoreAWebhook(
  webhookData
) {
  const inventoryItemId =
    webhookData.inventory_item_id;

  const locationId =
    webhookData.location_id;

  const available =
    webhookData.available;

  // ----------------------------------------------------------
  // Validate webhook
  // ----------------------------------------------------------
  if (
    !inventoryItemId ||
    !locationId ||
    available === undefined
  ) {
    throw new Error(
      "Invalid webhook data"
    );
  }

  // ----------------------------------------------------------
  // Get SKU from Store B
  // ----------------------------------------------------------
  const sku =
    await getSkuFromInventoryItem(
      "B",
      inventoryItemId
    );

  if (!sku) {
    throw new Error(
      `SKU not found in Store B for InventoryItem ${inventoryItemId}`
    );
  }

  console.log(
    "Store B SKU:",
    sku
  );

  // ----------------------------------------------------------
  // Find same SKU in Store A
  // ----------------------------------------------------------
  const storeAVariant =
    await findVariantBySku(
      "A",
      sku
    );

  if (!storeAVariant) {
    throw new Error(
      `SKU ${sku} not found in Store A`
    );
  }

  // ----------------------------------------------------------
  // Get Store A inventory levels
  // ----------------------------------------------------------
  const storeALevels =
    storeAVariant
      ?.inventoryItem
      ?.inventoryLevels
      ?.nodes || [];

  if (storeALevels.length === 0) {
    throw new Error(
      `Inventory location not found for SKU ${sku} in Store A`
    );
  }

  // ----------------------------------------------------------
  // For now use first Store A location
  // ----------------------------------------------------------
  const storeALevel =
    storeALevels[0];

  const storeALocationId =
    storeALevel.location.id;

  const storeAOldQuantity =
    storeALevel
      ?.quantities
      ?.find(
        (item) =>
          item.name === "available"
      )
      ?.quantity ?? 0;

  // ----------------------------------------------------------
  // Check if already same
  // ----------------------------------------------------------
  if (
    storeAOldQuantity ===
    available
  ) {
    return {
      message:
        "Store A inventory already in sync",

      sku,

      storeBQuantity:
        available,

      storeAQuantity:
        storeAOldQuantity,

      status:
        "ALREADY_IN_SYNC",
    };
  }

  // ----------------------------------------------------------
  // Update Store A
  // ----------------------------------------------------------
  const result =
    await updateInventory(
      "A",

      storeAVariant
        .inventoryItem
        .id,

      storeALocationId,

      available,

      storeAOldQuantity
    );

  return {
    message:
      "Store B → Store A inventory synced successfully",

    sku,

    storeBQuantity:
      available,

    storeAOldQuantity,

    storeANewQuantity:
      available,

    status:
      "UPDATED",

    result,
  };
}

// ============================================================
// EXPORT FUNCTIONS
// ============================================================
module.exports = {
  syncStoreAToStoreBWebhook,
  syncStoreBToStoreAWebhook,
};