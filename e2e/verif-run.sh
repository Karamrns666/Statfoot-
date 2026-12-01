mkdir -p load-out/ga-avant
export CHROME_PATH=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
for i in 1 2 3; do
npx -y lighthouse@12 https://www.ardentia-foot.com/ --quiet --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/ga-avant/lh-mobile-$i.json > load-out/lh-run.txt 2>&1 || true
npx -y lighthouse@12 https://www.ardentia-foot.com/ --quiet --preset=desktop --chrome-flags="--headless=new --no-sandbox" --only-categories=performance --output=json --output-path=load-out/ga-avant/lh-desktop-$i.json >> load-out/lh-run.txt 2>&1 || true
done
