mkdir -p conso-out
git fetch -q origin +refs/ci/verif-out:refs/ci/prev 2>/dev/null && git --work-tree=. checkout refs/ci/prev -- conso-out 2>/dev/null || true
node e2e/realtime-probe.mjs > conso-out/temps-reel-supabase-prod.txt 2>&1
node e2e/conso-prod.mjs > conso-out/verif-prod.txt 2>&1
cat conso-out/temps-reel-supabase-prod.txt conso-out/verif-prod.txt
