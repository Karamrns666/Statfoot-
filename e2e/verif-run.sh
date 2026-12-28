mkdir -p load-out
git fetch -q --depth 1 origin top10 && git worktree add -q /tmp/t10 FETCH_HEAD && cd /tmp/t10
npm ci > /dev/null 2>&1; npm i --no-save @playwright/test@1.63.0 > /dev/null 2>&1; npx vite build > /dev/null 2>&1
npx vite build --mode e2e --outDir dist-e2e > /dev/null 2>&1 || true
npx playwright test -c e2e/playwright.config.mjs stats-top10 --project=chromium-mobile --project=chromium-desktop --retries=0 > /tmp/t10.txt 2>&1
cd - > /dev/null; tail -80 /tmp/t10.txt > load-out/top10.txt; cp -r /tmp/t10/test-results/captures-top10 load-out/ 2>/dev/null
