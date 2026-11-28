# analyse de la fuite de données (noms de champs seulement)
mkdir -p leak-out
node e2e/leak-scan.mjs > leak-out/run.txt 2>&1
