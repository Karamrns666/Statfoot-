sleep 150
mkdir -p load-out
node e2e/data-snapshot.mjs apres2 > load-out/data-apres.txt 2>&1
node e2e/load-measure.mjs apres2 > load-out/run-apres.txt 2>&1
export CHROME_PATH=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
for i in 1 2; do
npx -y lighthouse@12 https://ardentia-foot.com/ --quiet --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/apres2/lh-mobile-$i.json > load-out/lh-run.txt 2>&1 || true
npx -y lighthouse@12 https://ardentia-foot.com/ --quiet --preset=desktop --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/apres2/lh-desktop-$i.json >> load-out/lh-run.txt 2>&1 || true
done
curl -sI https://ardentia-foot.com/ > load-out/apres2/entetes-apex.txt; curl -sI http://ardentia-foot.com/ >> load-out/apres2/entetes-apex.txt; curl -sI https://www.ardentia-foot.com/ >> load-out/apres2/entetes-apex.txt
