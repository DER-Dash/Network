#!/usr/bin/env python3
"""Build Watt Plan (the outage planning game). Run by src/build.py; also on its own:

    python3 src/wattplan/build.py

Writes wattplan/index.html (published at /wattplan/) and build/watt-plan.html (test copy: sets window.__WP_TEST
for the window.__wp hook, and links to the live site so it works opened straight from disk).
Styles: Gatekeeper's base.css (the shared planning-game look) plus wp.css. Script: engine.js then wp.js.
"""
import os,re
HERE=os.path.dirname(os.path.abspath(__file__));SRC=os.path.dirname(HERE);ROOT=os.path.dirname(SRC)
rd=lambda f:open(os.path.join(HERE,f),encoding='utf-8').read()
URL='https://www.wattsupelectricity.co.uk/wattplan/'
DESC='Watt Plan, a Watts Up outage planning game: fit a year of maintenance onto the calendar without leaving the network one fault from a blackout.'
LIVE_META=f'''<link rel="canonical" href="{URL}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Watts Up">
<meta property="og:title" content="Watt Plan">
<meta property="og:description" content="{DESC}">
<meta property="og:url" content="{URL}">
<link rel="apple-touch-icon" href="../icons/cr-apple-180.png">
'''
SW='''<script>if('serviceWorker' in navigator&&/^https:/.test(location.protocol))addEventListener('load',function(){navigator.serviceWorker.register('../sw.js',{scope:'../'}).catch(function(){});});</script>\n'''
def art():
    """The start page's cartoon: Watt Plan's card art on the home page (src/home/home.html), so the two match."""
    home=open(os.path.join(SRC,'home','home.html'),encoding='utf-8').read()
    m=re.search(r'<article class="card wp">.*?<div class="art">\s*(<svg.*?</svg>)',home,re.S);assert m,'Watt Plan card art'
    a=re.sub(r'<text([^>]*?) fill="(#[0-9A-Fa-f]{3,6})"',lambda x:f'<text{x.group(1)} fill="{x.group(2)}" style="fill:{x.group(2)}"',m.group(1))
    return re.sub(r'role="img" aria-label="[^"]*"','aria-hidden="true"',a,count=1)
def page(test,live=False):
    body=rd('wp.html');assert body.count('%%WPART%%')==1;body=body.replace('%%WPART%%',art())
    if not live:body=body.replace('href="../','href="https://www.wattsupelectricity.co.uk/')
    js=rd('engine.js')+'\n'+rd('wp.js')
    assert '</script' not in js
    return f'''<!doctype html>
<!-- © 2026 Steve Backhouse. All rights reserved. Not open source: see https://github.com/DER-Dash/Network/blob/main/LICENSE -->
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Watt Plan · Watts Up</title>
<meta name="description" content="{DESC}">
<meta name="theme-color" content="#0B1F3A">
{LIVE_META if live else ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap">
<style>
{open(os.path.join(SRC,'gatekeeper','base.css'),encoding='utf-8').read()}
{rd('wp.css')}</style>
</head>
<body>
{body}
<script>{'window.__WP_TEST=true;' if test else ''}
{js}</script>
{SW if live else ''}</body>
</html>
'''
os.makedirs(os.path.join(ROOT,'build'),exist_ok=True)
os.makedirs(os.path.join(ROOT,'wattplan'),exist_ok=True)
open(os.path.join(ROOT,'wattplan','index.html'),'w',encoding='utf-8').write(page(False,live=True));print('built wattplan/index.html')
p=os.path.join(ROOT,'build','watt-plan.html');open(p,'w',encoding='utf-8').write(page(True));print('built',p)
