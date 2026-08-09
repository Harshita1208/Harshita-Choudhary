require("dotenv").config();

const express = require("express");

const inventoryRoutes =
  require("./routes/inventoryRoutes");

const webhookRoutes =
  require("./routes/webhookRoutes");

const app = express();

// ============================================================
// JSON BODY PARSER
// ============================================================
app.use(express.json());

// Register inventory routes
app.use("/webhooks", webhookRoutes);

// ============================================================
// TEST SERVER
// ============================================================
app.get("/", (req, res) => {
  res.send(
    "Shopify Inventory Sync App is running!"
  );
});

// ============================================================
// INVENTORY ROUTES
// ============================================================
app.use(
  "/api/inventory",
  inventoryRoutes
);

// ============================================================
// WEBHOOK ROUTES
// ============================================================
app.use(
  "/webhooks",
  webhookRoutes
);

// ============================================================
// START SERVER
// ============================================================
const PORT =
  process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(
    `Server running on http://localhost:${PORT}`
  );
});