# contrôle de sécurité du site en ligne
sleep 120
mkdir -p security-out
node e2e/security-check.mjs > security-out/run.txt 2>&1
