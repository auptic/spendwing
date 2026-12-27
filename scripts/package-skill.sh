#!/bin/sh
set -eu
cd "$(dirname "$0")/../.agents/skills"
zip -q -FS ../../public/spendwing-checkout.zip spendwing-checkout/SKILL.md spendwing-checkout/scripts/checkout.mjs spendwing-checkout/scripts/products.json
