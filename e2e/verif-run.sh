# contrôle de sécurité APRÈS mise en ligne du lot 9
sleep 30
mkdir -p security-out
node e2e/security-check.mjs > security-out/run.txt 2>&1
