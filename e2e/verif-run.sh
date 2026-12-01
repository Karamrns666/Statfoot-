sleep 150
mkdir -p load-out/ga-apres load-out/ga
node e2e/ga-prod.mjs > load-out/ga/run.txt 2>&1
export CHROME_PATH=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
for i in 1 2 3; do
npx -y lighthouse@12 https://www.ardentia-foot.com/ --quiet --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/ga-apres/lh-mobile-$i.json > load-out/lh-run.txt 2>&1 || true
npx -y lighthouse@12 https://www.ardentia-foot.com/ --quiet --preset=desktop --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/ga-apres/lh-desktop-$i.json >> load-out/lh-run.txt 2>&1 || true
done
