# Polices arabes embarquables (OFL) : téléchargement, sous-ensemble arabe en woff2, rendu comparé du texte du billboard
set -x
mkdir -p font-out && cd font-out
curl -sSL -o cairo.ttf "https://github.com/google/fonts/raw/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf"
curl -sSL -o notokufi.ttf "https://github.com/google/fonts/raw/main/ofl/notokufiarabic/NotoKufiArabic%5Bwght%5D.ttf"
curl -sSL -o OFL-Cairo.txt "https://github.com/google/fonts/raw/main/ofl/cairo/OFL.txt"
ls -la
pip install --quiet fonttools brotli 2>&1 | tail -1
for f in cairo notokufi; do
  python3 -c "
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
f=TTFont('$f.ttf')
if 'fvar' in f: f=instancer.instantiateVariableFont(f,{a.axisTag:(700 if a.axisTag=='wght' else 0) for a in f['fvar'].axes})
f.save('$f-700.ttf')"
  pyftsubset $f-700.ttf --unicodes="U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFF,U+0020,U+00A0" --layout-features='*' --flavor=woff2 --output-file=$f-arabic-700.woff2
done
python3 -c "
import base64
t='الدوري الوطني للشركات لكرة القدم'
css=''
for n in ['cairo','notokufi']:
  css+=\"@font-face{font-family:%s;src:url(data:font/woff2;base64,%s) format('woff2')}\" % (n, base64.b64encode(open(n+'-arabic-700.woff2','rb').read()).decode())
open('test.html','w').write('<html><head><meta charset=utf-8><style>%s body{background:#04163D;color:#9cc7f5;font-size:44px;font-weight:700}</style></head><body>'%css+''.join('<p dir=rtl lang=ar style=\"font-family:%s\">%s — %s</p>'%(f,t,f) for f in ['cairo','notokufi'])+'</body></html>')"
cd ..
node -e "
const { chromium } = require('@playwright/test');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:400}});await p.goto('file://'+process.cwd()+'/font-out/test.html');await p.waitForTimeout(500);await p.screenshot({path:'font-out/rendu.png'});
await p.goto('https://www.ardentia-foot.com/');await p.waitForTimeout(4000);const el=await p.\$('.tagline-ar');if(el)await el.screenshot({path:'font-out/site-actuel.png'});await b.close()})()"
rm -f font-out/*.ttf
