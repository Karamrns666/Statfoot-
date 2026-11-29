# preuves sur le site en ligne
sleep 120
mkdir -p proofs-out security-out
node e2e/prod-proofs.mjs > proofs-out/run.txt 2>&1
node e2e/security-check.mjs > security-out/run.txt 2>&1
