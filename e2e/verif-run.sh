mkdir -p conso-out
node e2e/realtime-probe.mjs > conso-out/temps-reel-supabase.txt 2>&1
VARIANTS="avant=origin/main apres=origin/mise-en-ligne" MINUTES=10 bash e2e/conso-run.sh
