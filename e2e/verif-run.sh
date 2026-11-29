# cartes joueurs sur iPhone après correction
sleep 150
mkdir -p proofs-out
node e2e/iphone-cards.mjs > proofs-out/run.txt 2>&1
