#!/usr/bin/env python3
"""Build Losing Control · Power Cut, the switching exhibition edition. Run by src/build.py; also on its own:

    python3 src/powercut/build.py

Writes powercut/index.html (published at /powercut/) and build/power-cut-exhibition.html (the standalone copy to run
at a stand). One self-contained file each: the fonts (from src/storm/fonts), the QR codes and the switching engine
(sim.js, shared with the live wall) are built in.
"""
import os,base64
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE));STORM=os.path.join(os.path.dirname(HERE),'storm')
rd=lambda f,d=HERE:open(os.path.join(d,f),encoding='utf-8').read()
URL='https://www.wattsupelectricity.co.uk/powercut/'
FONTS=[('Barlow',w,f'barlow-latin-{w}-normal.woff2') for w in (400,500,600,700)]+\
  [('Barlow Condensed',w,f'barlow-condensed-latin-{w}-normal.woff2') for w in (500,600,700)]+\
  [('JetBrains Mono',w,f'jetbrains-mono-latin-{w}-normal.woff2') for w in (500,600,700)]
def fonts():
    out=['/* Fonts built in (SIL Open Font License 1.1): Barlow and Barlow Condensed by Jeremy Tribby, JetBrains Mono by JetBrains */']
    for fam,w,f in FONTS:
        b=base64.b64encode(open(os.path.join(STORM,'fonts',f),'rb').read()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{b}) format('woff2')}}")
    return '\n'.join(out)
def sim():
    s=rd('sim.js')
    return s.replace("if(typeof module!=='undefined')module.exports=PC;",'').replace('</script','<\\/script')
def netcss():
    s=rd('sim.js');a=s.index('const CSS=`')+len('const CSS=`');return s[a:s.index('`;',a)]
LIVE_META=f'''<meta name="robots" content="noindex">
<link rel="canonical" href="{URL}">
<meta name="description" content="Power Cut: a storm hits Valley Primary's 11 kV network. Find the fault, isolate it, backfeed from the next feeder and send a crew. A Watts Up game.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Watts Up">
<meta property="og:title" content="Voltage Valley · Power Cut">
<meta property="og:description" content="Get the lights back on: find the fault, isolate it, backfeed and repair.">
<meta property="og:url" content="{URL}">
<meta property="og:image" content="https://www.wattsupelectricity.co.uk/og-image.png">
<link rel="icon" href="../icons/cr-192.png">
<link rel="apple-touch-icon" href="../icons/cr-apple-180.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Power Cut">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
'''
def page(live):
    qr=rd('qr.svg').replace('<svg ','<svg aria-label="QR code for Power Cut at wattsupelectricity.co.uk/powercut" role="img" ',1)
    home=rd('qr-home.svg').replace('<svg ','<svg aria-label="QR code for wattsupelectricity.co.uk" role="img" ',1)
    return rd('powercut.html').replace('%%META%%',LIVE_META if live else '').replace('%%FONTS%%',fonts()).replace('%%NETCSS%%',netcss())\
        .replace('%%QR%%',qr).replace('%%QRHOME%%',home).replace('%%SIM%%',sim()).replace('%%KIT%%',open(os.path.join(os.path.dirname(HERE),'expo','kit.html'),encoding='utf-8').read())
def wr(p,s):
    p=os.path.join(ROOT,p);os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'w',encoding='utf-8').write(s);print('built',os.path.relpath(p,ROOT),len(s))
wr('powercut/index.html',page(True))
wr('build/power-cut-exhibition.html',page(False))
