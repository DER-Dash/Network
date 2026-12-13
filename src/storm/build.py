#!/usr/bin/env python3
"""Build Losing Control · Storm Day, the exhibition edition. Run by src/build.py; also on its own:

    python3 src/storm/build.py

Writes storm/index.html (published at /storm/), build/storm-day-exhibition.html (the standalone copy to run
at a stand, offline included), and the live wall for the stand's big screen (Storm Day, Power Cut and generation tiles, races, and Power Cut team games): storm/wall/index.html (/storm/wall/)
and build/storm-wall.html. Both are one self-contained file: the fonts (SIL Open Font License, see fonts/)
and the QR code are built in.
"""
import os,base64
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
rd=lambda f:open(os.path.join(HERE,f),encoding='utf-8').read()
URL='https://www.wattsupelectricity.co.uk/storm/'
FONTS=[('Barlow',w,f'barlow-latin-{w}-normal.woff2') for w in (400,500,600,700)]+\
  [('Barlow Condensed',w,f'barlow-condensed-latin-{w}-normal.woff2') for w in (500,600,700)]+\
  [('JetBrains Mono',w,f'jetbrains-mono-latin-{w}-normal.woff2') for w in (500,600,700)]
def fonts():
    out=['/* Fonts built in (SIL Open Font License 1.1): Barlow and Barlow Condensed by Jeremy Tribby, JetBrains Mono by JetBrains */']
    for fam,w,f in FONTS:
        b=base64.b64encode(open(os.path.join(HERE,'fonts',f),'rb').read()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{b}) format('woff2')}}")
    return '\n'.join(out)
LIVE_META=f'''<meta name="robots" content="noindex">
<link rel="canonical" href="{URL}">
<meta name="description" content="Storm Day: keep Voltage Valley inside its firm capacity through a storm, using batteries, a gas engine, demand response and curtailment. A Watts Up game.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Watts Up">
<meta property="og:title" content="Voltage Valley · Storm Day">
<meta property="og:description" content="Keep it in the green: run Voltage Valley through a storm with flexibility.">
<meta property="og:url" content="{URL}">
<meta property="og:image" content="https://www.wattsupelectricity.co.uk/og-image.png">
<link rel="icon" href="../icons/cr-192.png">
<link rel="apple-touch-icon" href="../icons/cr-apple-180.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Storm Day">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
'''
def page(live):
    qr=rd('qr.svg').replace('<svg ','<svg aria-label="QR code for Storm Day at wattsupelectricity.co.uk/storm" role="img" ',1)
    return rd('storm.html').replace('%%META%%',LIVE_META if live else '').replace('%%FONTS%%',fonts()).replace('%%QR%%',qr).replace('%%KIT%%',open(os.path.join(os.path.dirname(HERE),'expo','kit.html'),encoding='utf-8').read()).replace('%%QRHOME%%',rd('qr-home.svg').replace('<svg ','<svg aria-label="QR code for wattsupelectricity.co.uk" role="img" ',1))
def wr(p,s):
    p=os.path.join(ROOT,p);os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'w',encoding='utf-8').write(s);print('built',os.path.relpath(p,ROOT),len(s))
wr('storm/index.html',page(True))
wr('build/storm-day-exhibition.html',page(False))
WALL_META=f'<link rel="canonical" href="{URL}wall/">\n<link rel="icon" href="../../icons/cr-192.png">\n'
# The wall also runs Power Cut team games and draws Power Cut tiles: the switching engine comes from src/powercut/sim.js
PCSIM=open(os.path.join(os.path.dirname(HERE),'powercut','sim.js'),encoding='utf-8').read()
def wall(live):
    sim=PCSIM.replace("if(typeof module!=='undefined')module.exports=PC;",'').replace('</script','<\\/script')
    a=PCSIM.index('const CSS=`')+len('const CSS=`');css=PCSIM[a:PCSIM.index('`;',a)]
    return rd('wall.html').replace('%%META%%',WALL_META if live else '').replace('%%FONTS%%',fonts()).replace('%%QRLIB%%',rd('lib/qrcode.js')).replace('%%NETCSS%%',css).replace('%%SIM%%',sim)
wr('storm/wall/index.html',wall(True))
wr('build/storm-wall.html',wall(False))
