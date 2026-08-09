const {
  syncStoreAToStoreBWebhook,
  syncStoreBToStoreAWebhook,
} = require("../services/webhookService");

// ============================================================
// STORE A → STORE B WEBHOOK
// ============================================================
async function inventoryUpdateWebhook(
  req,
  res
) {
  try {
    console.log(
      "=========================================="
    );

    console.log(
      "STORE A INVENTORY WEBHOOK RECEIVED"
    );

    console.log(
      "Webhook body:",
      JSON.stringify(
        req.body,
        null,
        2
      )
    );

    const result =
      await syncStoreAToStoreBWebhook(
        req.body
      );

    return res.status(200).json(
      result
    );

  } catch (error) {
    console.error(
      "STORE A → STORE B WEBHOOK ERROR:",
      error
    );

    return res.status(500).json({
      message:
        "Store A → Store B webhook failed",

      error:
        error.message,
    });
  }
}

// ============================================================
// STORE B → STORE A WEBHOOK
// ============================================================
async function inventoryUpdateWebhookB(
  req,
  res
) {
  try {
    console.log(
      "=========================================="
    );

    console.log(
      "STORE B INVENTORY WEBHOOK RECEIVED"
    );

    console.log(
      "Webhook body:",
      JSON.stringify(
        req.body,
        null,
        2
      )
    );

    const result =
      await syncStoreBToStoreAWebhook(
        req.body
      );

    return res.status(200).json(
      result
    );

  } catch (error) {
    console.error(
      "STORE B → STORE A WEBHOOK ERROR:",
      error
    );

    return res.status(500).json({
      message:
        "Store B → Store A webhook failed",

      error:
        error.message,
    });
  }
}

// ============================================================
// EXPORT CONTROLLERS
// ============================================================
module.exports = {
  inventoryUpdateWebhook,
  inventoryUpdateWebhookB,
};