mkdir -p conso-out
node e2e/realtime-probe.mjs > conso-out/temps-reel-supabase.txt 2>&1
cat conso-out/temps-reel-supabase.txt
VARIANTS="avant=origin/main" MINUTES=10 bash e2e/conso-run.sh
