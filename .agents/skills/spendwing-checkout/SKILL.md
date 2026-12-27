---
name: spendwing-checkout
description: Prepare a simulated Spendwing checkout for an agent tool purchase. Use when asked to preview a sandbox order or test wallet approval limits with Spendwing.
---

Choose one synthetic SKU from the request. If the user hasn't specified a product, ask them to choose. The sandbox offers compute ($12), search ($8), and inference ($36) in USD. Provider names and prices are illustrative.

Run `node "<skill-directory>/scripts/checkout.mjs" compute` with the requested SKU in place of compute. Resolve the script relative to this file. Node 22+ works without packages. Reuse the same generated URL for retries of an existing request. Use a new request only for a new purchase.

Show the user the item, USD total, and local review link. The link expects the Spendwing app running at http://127.0.0.1:5173 on the user's machine. If unavailable, report the preview only. The wallet evaluates spending limits and duplicate requests when opened. Leave the final decision to the user in the wallet. Never collect credentials, approve on the user's behalf, or describe a preview as a completed purchase. This workflow cannot charge a card.
