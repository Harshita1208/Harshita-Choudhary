require("dotenv").config();

async function shopifyGraphQL(store, query, variables = {}) {

  let SHOPIFY_STORE;
  let ACCESS_TOKEN;

  if (store === "A") {
    SHOPIFY_STORE = process.env.STORE_A_SHOPIFY_STORE;
    ACCESS_TOKEN = process.env.STORE_A_ACCESS_TOKEN;
  } else if (store === "B") {
    SHOPIFY_STORE = process.env.STORE_B_SHOPIFY_STORE;
    ACCESS_TOKEN = process.env.STORE_B_ACCESS_TOKEN;
  } else {
    throw new Error(`Unknown store: ${store}`);
  }

  const API_VERSION = process.env.SHOPIFY_API_VERSION;

  const response = await fetch(
    `https://${SHOPIFY_STORE}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": ACCESS_TOKEN,
      },
      body: JSON.stringify({
        query,
        variables,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok || data.errors) {
    console.error(data);
    throw new Error("Shopify GraphQL API request failed");
  }

  return data.data;
}

module.exports = {
  shopifyGraphQL,
};