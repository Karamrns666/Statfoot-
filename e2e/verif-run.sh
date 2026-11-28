# contrôle de sécurité du site en ligne + polices arabes
bash e2e/arabic-font.sh > font-run.txt 2>&1; mkdir -p font-out; mv font-run.txt font-out/
sleep 60
mkdir -p security-out
node e2e/security-check.mjs > security-out/run.txt 2>&1
