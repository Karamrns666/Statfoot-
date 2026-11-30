# mesures de chargement AVANT (ardentia-foot.com sans www)
mkdir -p load-out
node e2e/load-measure.mjs avant > load-out/run-avant.txt 2>&1
# Lighthouse accueil
for f in mobile desktop; do npx -y lighthouse@12 https://ardentia-foot.com/ --quiet --chrome-flags="--headless=new --no-sandbox" $([ $f = desktop ] \&\& echo --preset=desktop) --only-categories=performance --output=json --output-path=load-out/avant/lh-$f.json > /dev/null 2>\&1 || true; done
