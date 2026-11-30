# mesures de chargement AVANT (ardentia-foot.com sans www)
mkdir -p load-out
node e2e/load-measure.mjs avant > load-out/run-avant.txt 2>&1
# Lighthouse accueil (Chromium de Playwright)
export CHROME_PATH=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
npx -y lighthouse@12 https://ardentia-foot.com/ --quiet --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/avant/lh-mobile.json > load-out/lh-run.txt 2>&1 || true
npx -y lighthouse@12 https://ardentia-foot.com/ --quiet --preset=desktop --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/avant/lh-desktop.json >> load-out/lh-run.txt 2>&1 || true
