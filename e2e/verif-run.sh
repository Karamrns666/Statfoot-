mkdir -p load-out
curl -s --compressed 'https://www.ardentia-foot.com/api/data?part=current' -o load-out/current.json
curl -s --compressed 'https://www.ardentia-foot.com/version.json' -o load-out/version.json
ls -la load-out
