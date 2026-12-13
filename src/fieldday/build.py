#!/usr/bin/env python3
"""Build Field Day (you're the crew: switching, locks, proving dead, earthing and permits). Run by src/build.py; also on its own:

    python3 src/fieldday/build.py

Writes field-day/index.html (published at /field-day/) and build/field-day.html (test copy: sets window.__FD_TEST
for the window.__fd hook, and links to the live site so it works opened straight from disk).
Styles: Gatekeeper's base.css (the shared planning-game look) plus fd.css. Start-page cartoon: art.svg.
"""
import os
HERE=os.path.dirname(os.path.abspath(__file__));SRC=os.path.dirname(HERE);ROOT=os.path.dirname(SRC)
rd=lambda f:open(os.path.join(HERE,f),encoding='utf-8').read()
URL='https://www.wattsupelectricity.co.uk/field-day/'
DESC='Field Day, a Watts Up game: you\'re the crew. Drive out, open the right switch, prove it dead, earth it, write the permit, and say no when Control gets it wrong.'
LIVE_META=f'''<link rel="canonical" href="{URL}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Watts Up">
<meta property="og:title" content="Field Day">
<meta property="og:description" content="{DESC}">
<meta property="og:url" content="{URL}">
<link rel="apple-touch-icon" href="../icons/cr-apple-180.png">
'''
SW='''<script>if('serviceWorker' in navigator&&/^https:/.test(location.protocol))addEventListener('load',function(){navigator.serviceWorker.register('../sw.js',{scope:'../'}).catch(function(){});});</script>\n'''
def page(test,live=False):
    body=rd('fd.html');assert body.count('%%FDART%%')==1;body=body.replace('%%QR%%',rd('qr.svg').replace('<svg ','<svg role="img" aria-label="QR code for Field Day at wattsupelectricity.co.uk/field-day" ',1));body=body.replace('%%FDART%%',rd('art.svg').replace('role="img"','aria-hidden="true" data-role="img"',1))
    if not live:body=body.replace('href="../','href="https://www.wattsupelectricity.co.uk/')
    js=rd('fd.js');assert '</script' not in js
    return f'''<!doctype html>
<!-- © 2026 Steve Backhouse. All rights reserved. Not open source: see https://github.com/DER-Dash/Network/blob/main/LICENSE -->
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Field Day · Watts Up</title>
<meta name="description" content="{DESC}">
<meta name="theme-color" content="#0B1F3A">
{LIVE_META if live else ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap">
<style>
{open(os.path.join(SRC,'gatekeeper','base.css'),encoding='utf-8').read()}
{rd('fd.css')}</style>
</head>
<body>
{body}
<script>{'window.__FD_TEST=true;' if test else ''}
{js}</script>
{SW if live else ''}</body>
</html>
'''
os.makedirs(os.path.join(ROOT,'build'),exist_ok=True)
os.makedirs(os.path.join(ROOT,'field-day'),exist_ok=True)
open(os.path.join(ROOT,'field-day','index.html'),'w',encoding='utf-8').write(page(False,live=True));print('built field-day/index.html')
p=os.path.join(ROOT,'build','field-day.html');open(p,'w',encoding='utf-8').write(page(True));print('built',p)
