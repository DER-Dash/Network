#!/usr/bin/env python3
"""Build Losing Control's generation shifts (Sunny Sunday, Storm day, Cold Thursday). Run by src/build.py; also on its own:

    python3 src/gen/build.py

The generation shifts play on the Storm Day screen (src/storm/storm.html): this page takes its styles and fonts from
there, so the two always look the same. Writes generation/index.html (published at /generation/, where Losing
Control's Generation option and ?mode=gen go) and build/generation-shifts.html (a copy that opens anywhere, for testing).
"""
import os
HERE=os.path.dirname(os.path.abspath(__file__));SRC=os.path.dirname(HERE);ROOT=os.path.dirname(SRC)
rd=lambda *f:open(os.path.join(SRC,*f),encoding='utf-8').read()
URL='https://www.wattsupelectricity.co.uk/generation/'
storm=rd('storm','storm.html')
a=storm.index('%%FONTS%%\n')+len('%%FONTS%%\n');b=storm.index('</style>',a)
CSS=storm[a:b].replace('Losing Control · Storm Day, exhibition edition.','Shared with the generation shifts (src/gen):',1)
def fonts():
    import base64
    F=[('Barlow',w,f'barlow-latin-{w}-normal.woff2') for w in (400,500,600,700)]+\
      [('Barlow Condensed',w,f'barlow-condensed-latin-{w}-normal.woff2') for w in (500,600,700)]+\
      [('JetBrains Mono',w,f'jetbrains-mono-latin-{w}-normal.woff2') for w in (500,600,700)]
    out=['/* Fonts built in (SIL Open Font License 1.1): Barlow and Barlow Condensed by Jeremy Tribby, JetBrains Mono by JetBrains */']
    for fam,w,f in F:
        d=base64.b64encode(open(os.path.join(SRC,'storm','fonts',f),'rb').read()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{d}) format('woff2')}}")
    return '\n'.join(out)
LIVE_META=f'''<link rel="canonical" href="{URL}">
<meta name="description" content="Firm Capacity: keep Blackout Canyon inside its firm capacity on a sunny Sunday, a storm day and a cold Thursday, using batteries, a gas engine, demand response and curtailment. A Watts Up game.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Watts Up">
<meta property="og:title" content="Firm Capacity · Watts Up">
<meta property="og:description" content="Keep it in the green: balance generation and flexibility to keep Blackout Canyon inside firm capacity.">
<meta property="og:url" content="{URL}">
<meta property="og:image" content="https://www.wattsupelectricity.co.uk/og-image.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="../icons/gen-192.png">
<link rel="apple-touch-icon" href="../icons/gen-apple-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
'''
PWA='''<script>if('serviceWorker' in navigator&&/^https:/.test(location.protocol))addEventListener('load',function(){navigator.serviceWorker.register('../sw.js',{scope:'../'}).catch(function(){});});</script>'''
def slides():
    """The display-mode and demo slides: the Watts Up games as the home page shows them (art, kind, name, blurb,
    features), so they stay in step with src/home/home.html. Firm Capacity's own card is the title slide."""
    import re
    home=rd('home','home.html');out={}
    for m in re.finditer(r'<article class="card (\w+)">(.*?)</article>',home,re.S):
        cls,body=m.group(1),m.group(2)
        art=re.search(r'<div class="art">\s*(<svg.*?</svg>)',body,re.S).group(1)
        art=re.sub(r'class="([^"]*)"',lambda x:'class="'+' '.join('ks-'+c for c in x.group(1).split())+'"',art)
        art=art.replace('var(--sky)','var(--ks-sky)').replace('var(--grass-2)','#6fae63').replace('var(--grass)','var(--ks-grass)').replace('var(--outline)','#0B1F3A')
        art=re.sub(r'<text([^>]*?) fill="(#[0-9A-Fa-f]{3,6})"',lambda x:f'<text{x.group(1)} fill="{x.group(2)}" style="fill:{x.group(2)}"',art)
        art=re.sub(r'role="img" aria-label="[^"]*"','aria-hidden="true"',art,count=1)
        g=lambda r:re.search(r,body,re.S).group(1).strip()
        out[cls]=dict(art=art,kind=g(r'<p class="kind">(.*?)</p>'),name=g(r'<h3>(.*?)</h3>'),blurb=g(r'<h3>.*?</h3>\s*<p>(.*?)</p>'),
                      feats=re.findall(r'<li>(.*?)</li>',g(r'<ul class="feat">(.*?)</ul>')),href=g(r'class="btn btn-play" href="([^"]*)"'))
    for k in ('fcap','lc','fl','gk'):assert k in out,k
    qr='<img src="../brand/watts-up-qr.svg" alt="" width="150" height="150">'
    f=out['fcap']
    h=[f'<section class="ks-s ks-title" data-ms="9000" hidden><div class="ks-art">{f["art"]}</div><div class="ks-txt"><p class="ks-eb">Watts Up games</p>'
       f'<h2 class="ks-h">Firm Capacity</h2><p class="ks-big">Keep it in the <em>green</em></p><p class="ks-d">{f["blurb"]}</p>'
       f'<p class="ks-url">wattsupelectricity.co.uk<b>/generation</b></p></div></section>']
    for k,c in (('lc','#6fb0ff'),('fl','#ff8a55'),('gk','#52b886')):
        x=out[k];li=''.join(f'<li>{t}</li>' for t in x['feats'])
        h.append(f'<section class="ks-s" style="--ks-c:{c}" data-ms="10000" hidden><div class="ks-art">{x["art"]}</div><div class="ks-txt"><p class="ks-eb">Also from Watts Up</p>'
                 f'<p class="ks-kind">{x["kind"]}</p><h2 class="ks-h">{x["name"]}</h2><p class="ks-d">{x["blurb"]}</p><ul class="ks-f">{li}</ul>'
                 f'<p class="ks-url">wattsupelectricity.co.uk<b>/{x["href"].strip("/")}</b></p></div></section>')
    return ('<div id="kShow" class="kshow" hidden aria-live="polite">'+''.join(h)+
            f'<aside class="ks-qr">{qr}<span>Scan to play</span></aside><i class="ks-bar" aria-hidden="true"></i></div>')
def page(live):
    s=rd('gen','gen.html')
    for k in ('%%META%%','%%FONTS%%','%%STORMCSS%%','%%PWA%%','%%SLIDES%%'):assert s.count(k)==1,k
    return s.replace('%%SLIDES%%',slides()).replace('%%META%%',LIVE_META if live else '').replace('%%FONTS%%',fonts()).replace('%%STORMCSS%%',CSS).replace('%%PWA%%',PWA if live else '')
def wr(p,s):
    p=os.path.join(ROOT,p);os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'w',encoding='utf-8').write(s);print('built',os.path.relpath(p,ROOT),len(s))
wr('generation/index.html',page(True))
wr('build/generation-shifts.html',page(False))
