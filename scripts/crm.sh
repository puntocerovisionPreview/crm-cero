#!/usr/bin/env bash
# Atajo del puente Claude ↔ CRM: se llama desde cualquier carpeta.
#   bash C:/CERO_EMPRESA/04_SISTEMAS/crm-cero/scripts/crm.sh cliente PAF-013
D="C:/CERO_EMPRESA/04_SISTEMAS/crm-cero"
exec node "$D/node_modules/tsx/dist/cli.mjs" "$D/scripts/claude-crm.ts" "$@"
