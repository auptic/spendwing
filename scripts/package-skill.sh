#!/bin/sh
set -eu
cd "$(dirname "$0")/../.agents/skills"
zip -q -FS ../../public/spendwing-checkout.zip \
  spendwing-checkout/SKILL.md spendwing-checkout/package.json \
  spendwing-checkout/package-lock.json spendwing-checkout/scripts/products.json \
  spendwing-checkout/scripts/checkout.mjs spendwing-checkout/scripts/shop.mjs \
  spendwing-checkout/scripts/catalog.mjs spendwing-checkout/scripts/link.mjs \
  spendwing-checkout/scripts/link-order.mjs spendwing-checkout/scripts/mercator.mjs
