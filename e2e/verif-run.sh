# APRÈS mise en ligne des lots 1 à 8
sleep 150
mkdir -p security-out perf-out
node e2e/security-check.mjs > security-out/run.txt 2>&1
node e2e/perf-measure.mjs apres > perf-out/run-apres.txt 2>&1
