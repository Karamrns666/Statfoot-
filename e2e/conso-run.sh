# Mesure de consommation du match centre sur le banc local, avec les vraies données publiques du site.
#   VARIANTS="avant=origin/main apres=origin/mise-en-ligne" bash e2e/conso-run.sh
set -x
OUT=$PWD/conso-out; mkdir -p "$OUT"
echo "127.0.0.1 mbl.localhost" | sudo tee -a /etc/hosts > /dev/null
# données publiques (les mêmes que celles servies à tout visiteur)
curl -s https://www.ardentia-foot.com/api/data?part=current > /tmp/cur.json
curl -s https://www.ardentia-foot.com/api/data?part=history > /tmp/hist.json
node e2e/data-sizes.mjs /tmp/cur.json /tmp/hist.json > "$OUT/tailles-donnees.txt" 2>&1
port=0
for v in ${VARIANTS:-avant=origin/main}; do
  name=${v%%=*}; ref=${v#*=}
  git fetch -q --depth=1 origin "+refs/heads/${ref#origin/}:refs/remotes/$ref" || true
  git worktree add -f "/tmp/$name" "$ref" > /dev/null 2>&1
  (cd "/tmp/$name" && npm ci > /dev/null 2>&1)
  for dev in chromium webkit; do
    port=$((port+1))
    (cd "/tmp/$name" && VITE_SUPABASE_URL=http://localhost:5432$port npx vite build --mode e2e --outDir "dist-$dev" > "$OUT/build-$name-$dev.txt" 2>&1 || true)
    node e2e/mock/server.mjs --dist "/tmp/$name/dist-$dev" --api "/tmp/$name/api" --site 418$port --supa 5432$port --data /tmp/rows.json > "$OUT/serveur-$name-$dev.txt" 2>&1 &
  done
done
sleep 5
port=0; pids=""
for v in ${VARIANTS:-avant=origin/main}; do
  name=${v%%=*}
  for dev in chromium webkit; do
    port=$((port+1))
    node e2e/mock/measure.mjs --base http://mbl.localhost:418$port --device $dev --label $name --out "$OUT" --minutes ${MINUTES:-10} > "$OUT/run-$name-$dev.txt" 2>&1 &
    pids="$pids $!"
  done
done
wait $pids
node e2e/conso-table.mjs "$OUT" > "$OUT/tableau.txt" 2>&1
cat "$OUT/tableau.txt"
