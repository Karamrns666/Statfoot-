mkdir -p load-out
curl -s --compressed 'https://www.ardentia-foot.com/api/data?part=current' -o load-out/current.json
curl -s --compressed 'https://www.ardentia-foot.com/api/data?part=history' -o load-out/history.json
ls -la load-out
