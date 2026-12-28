mkdir -p load-out
node e2e/private-read.mjs
node e2e/conseil-prod.mjs 2>&1 | tee load-out/conseil-log.txt
