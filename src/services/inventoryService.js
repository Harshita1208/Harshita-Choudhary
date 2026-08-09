const crypto = require("crypto");
const { shopifyGraphQL } = require("../shopify");

// ============================================================
// GET STORE A INVENTORY
// Fetch products, variants and available inventory from Store A
// ============================================================
async function getStoreAInventory() {
  const query = `
    query GetAllProducts {
      products(first: 50) {
        nodes {
          title

          variants(first: 50) {
            nodes {
              id
              title
              sku

              inventoryItem {
                id
                tracked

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
      }
    }
  `;

  const storeA = await shopifyGraphQL("A", query);

  const products = storeA?.products?.nodes || [];

  const inventoryData = [];

  // Loop through every product
  for (const product of products) {
    // Loop through every variant
    for (const variant of product.variants.nodes) {
      // Skip variant if SKU is missing
      if (!variant.sku) {
        continue;
      }

      // Skip if inventory item is missing
      if (!variant.inventoryItem) {
        continue;
      }

      // Loop through every inventory location
      for (const level of variant.inventoryItem.inventoryLevels.nodes) {
        // Get available quantity
        const availableQuantity =
          level.quantities.find(
            (item) => item.name === "available"
          )?.quantity ?? 0;

        // Store clean inventory data
        inventoryData.push({
          sku: variant.sku,
          inventoryItemId: variant.inventoryItem.id,
          locationId: level.location.id,
          locationName: level.location.name,
          quantity: availableQuantity,
        });
      }
    }
  }

  return inventoryData;
}

// ============================================================
// FIND SKU IN STORE B
// Search Store B using SKU
// ============================================================
async function findSkuInStoreB(sku) {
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

  const storeB = await shopifyGraphQL("B", query, {
    query: `sku:${sku}`,
  });

  return storeB?.productVariants?.nodes?.[0] || null;
}

// ============================================================
// UPDATE STORE B INVENTORY
// Set Store B inventory equal to Store A quantity
// ============================================================
async function updateStoreBInventory(
  inventoryItemId,
  locationId,
  newQuantity,
  oldQuantity
) {
  // Create unique key for this inventory update
  const idempotencyKey = crypto.randomUUID();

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

  const result = await shopifyGraphQL(
    "B",
    mutation,
    variables
  );

  return result;
}

// ============================================================
// SYNC STORE A → STORE B
// Get quantity from Store A and update Store B
// ============================================================
async function syncStoreAToStoreB(sku) {
  // ----------------------------------------------------------
  // 1. GET SKU FROM STORE A
  // ----------------------------------------------------------
  const storeAQuery = `
    query GetProductBySKU($query: String!) {
      productVariants(
        first: 1
        query: $query
      ) {
        nodes {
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

  const storeA = await shopifyGraphQL(
    "A",
    storeAQuery,
    {
      query: `sku:${sku}`,
    }
  );

  const storeAVariant =
    storeA?.productVariants?.nodes?.[0];

  if (!storeAVariant) {
    throw new Error(
      `SKU ${sku} not found in Store A`
    );
  }

  // ----------------------------------------------------------
  // 2. GET STORE A INVENTORY LEVEL
  // ----------------------------------------------------------
  const storeALevel =
    storeAVariant
      ?.inventoryItem
      ?.inventoryLevels
      ?.nodes?.[0];

  if (!storeALevel) {
    throw new Error(
      `Inventory location not found for SKU ${sku} in Store A`
    );
  }

  // Get Store A available quantity
  const storeAQuantity =
    storeALevel
      ?.quantities
      ?.find(
        (item) => item.name === "available"
      )
      ?.quantity ?? 0;

  // ----------------------------------------------------------
  // 3. FIND SAME SKU IN STORE B
  // ----------------------------------------------------------
  const storeB =
    await findSkuInStoreB(sku);

  if (!storeB) {
    throw new Error(
      `SKU ${sku} not found in Store B`
    );
  }

  // ----------------------------------------------------------
  // 4. GET STORE B INVENTORY LEVEL
  // ----------------------------------------------------------
  const storeBLevel =
    storeB
      ?.inventoryItem
      ?.inventoryLevels
      ?.nodes?.[0];

  if (!storeBLevel) {
    throw new Error(
      `Inventory location not found for SKU ${sku} in Store B`
    );
  }

  // Get current Store B quantity
  const storeBQuantity =
    storeBLevel
      ?.quantities
      ?.find(
        (item) => item.name === "available"
      )
      ?.quantity ?? 0;

  // ----------------------------------------------------------
  // 5. CHECK IF BOTH STORES ARE ALREADY IN SYNC
  // ----------------------------------------------------------
  if (storeAQuantity === storeBQuantity) {
    return {
      message: "Inventory already in sync",
      sku,
      storeAQuantity,
      storeBQuantity,
      status: "ALREADY_IN_SYNC",
    };
  }

  // ----------------------------------------------------------
  // 6. UPDATE STORE B
  // ----------------------------------------------------------
  const updateResult =
    await updateStoreBInventory(
      storeB.inventoryItem.id,
      storeBLevel.location.id,
      storeAQuantity,
      storeBQuantity
    );

  // ----------------------------------------------------------
  // 7. RETURN RESULT
  // ----------------------------------------------------------
  return {
    message: "Inventory synced successfully",
    sku,

    storeAQuantity,

    storeBOldQuantity:
      storeBQuantity,

    storeBNewQuantity:
      storeAQuantity,

    status: "UPDATED",

    result: updateResult,
  };
}

// ============================================================
// EXPORT FUNCTIONS
// ============================================================
module.exports = {
  getStoreAInventory,
  findSkuInStoreB,
  updateStoreBInventory,
  syncStoreAToStoreB,
};