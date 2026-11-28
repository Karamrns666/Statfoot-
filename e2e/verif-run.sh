# mesures de performance AVANT (site en ligne actuel)
mkdir -p perf-out
node e2e/perf-measure.mjs avant > perf-out/run-avant.txt 2>&1
