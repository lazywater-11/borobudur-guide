"""Download chosen Wikimedia Commons images (thumb ~1400px) as webp + record author/licence in content/credits.json."""
import json, re, subprocess, sys, time, urllib.parse, io, os
from PIL import Image

UA = 'BorobudurGuideBuilder/1.0 (personal offline guide)'
PICKS = {
 'aerial':        'COLLECTIE TROPENMUSEUM Luchtfoto van de Borobudur TMnr 60043400.jpg',
 'panorama':      'Borobudur Panoramic View.jpg',
 'relief_map':    'Borobudur Reliefs Position en.svg',
 'hidden_corner': 'Borobudur - Karmawibhangga - 013 Karmavibhanga Section Uncovered (11831905453).jpg',
 'karma_panel':   'The Law of Karma, Panel 0.20 (full), Borobudur 0964.jpg',
 'lute_hidden':   'Lute from Borobudur, the buried "hidden base" section, cropped from photo by Kassian Céphas, 1890-1891.jpg',
 'gate':          'COLLECTIE TROPENMUSEUM Poort op de Borobudur met een doorkijkje naar de bovenste stupa TMnr 60046133.jpg',
 'lv013':         "Borobudur - Lalitavistara - 013 E, The Bodhisattva enters Queen Maya's Womb (11247878213).jpg",
 'lv028':         'Borobudur - Lalitavistara - 028 S, Queen Maya gives Birth (11247434574).jpg',
 'lv056':         'Borobudur - Lalitavistara - 056 W, Siddhartha sees an Old Man (11246609295).jpg',
 'lv067':         'Borobudur - Lalitavistara - 067 W, Siddhartha cuts his Hair (11246401214).jpg',
 'lv094':         'Borobudur - Lalitavistara - 094 N, Mara and his Army attack the Bodhisattva who calls the Earth to Witness to his virtue (11249032116).jpg',
 'lv120':         'Borobudur - Lalitavistara - 120 E, The Buddha teaches the Dhamma to Gods and Men (11248482375).jpg',
 'mh005':         'Borobudur - Divyavadana - 005 E, The hunter captures Manohara, while others flee (11703742273).jpg',
 'mh011':         'Borobudur - Divyavadana - 011 E, Manohara makes her Escape (11703454553).jpg',
 'ship':          'Borobudur Ship - relief.JPG',
 'ship_replica':  'Samudra Raksa Borobudur Ship.jpg',
 'ship_route':    'Borobudur ship expedition route.jpg',
 'musician':      'Musician Borobudur.jpg',
 'lute':          'Borobudur lute 9th century.jpg',
 'm_east':        'Borobudur - Buddha Statue - 005 Bhumisparsa Mudra, Akshobhya (11679214923).jpg',
 'm_south':       'Borobudur - Buddha Statue - 018 Vara Mudra, Ratnasambhava (11679158814).jpg',
 'm_west':        'Borobudur - Buddha Statue - 025 Dhyana Mudra, Amitabha (11679493376).jpg',
 'm_north':       '111-Amoghasiddhi-Abhaya-Mudra-Original.jpg',
 'm_top5':        'Borobudur - Buddha Statue - 041 Vitarka Mudra (11678522145).jpg',
 'm_stupa':       'Buddha in the Stupa Borobudur.jpg',
 'gandavyuha':    'Borobudur - Gandavyuha - 002 Level 2, East Wall (8600735063).jpg',
 'stupas':        'Borobudur Upper Terrace 1008.jpg',
 'stupas_sunrise':'Sunrise over the Stupas (6139921505).jpg',
 'main_stupa':    'Borobudur stupas on upper terrace.jpg',
 'merapi':        'Borobudur View - 003 Mount Merapi Smoking (11679222923).jpg',
 'menoreh':       'KITLV 40192 - Kassian Céphas - Stupa terraces of Borobudur overlooking the Menorehmountains - 1902.tif',
 'unfinished':    'The Unfinished Buddha of Borobudur at Karmawibhangga Museum.jpg',
 'spout':         'Borobudur spout.jpg',
 'old_1873':      'Borobudur, gezien vanuit de Basanggrahan uit Borobudur Series no. 1 PK-F-61.359, PK-F-65.2200.tiff',
 'm_south_b':    'Borobudur - Buddha Statue - 020 Vara Mudra, Ratnasambhava (11678762125).jpg',
 'm_south_c':    'Borobudur - Buddha Statue - 022 Vara Mudra, Ratnasambhava (11678995903).jpg',
 'm_west_b':     'Borobudur - Buddha Statue - 028 Dhyana Mudra, Amitabha (11678925843).jpg',
 'm_east_b':     'Borobudur - Buddha Statue - 010 Bhumisparsa Mudra, Akshobhya (11679684206).jpg',
 'headless':      'Headless Buddha in Borobudur Temple.jpg',
}

def api(params):
    q = urllib.parse.urlencode({**params, 'format': 'json'})
    for _ in range(6):
        r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, 'https://commons.wikimedia.org/w/api.php?' + q], capture_output=True)
        try: return json.loads(r.stdout)
        except Exception: time.sleep(15)
    raise RuntimeError('api failed')

def strip(html): return re.sub(r'<[^>]+>', '', html or '').strip()

os.makedirs('assets/img', exist_ok=True)
credits = json.load(open('content/credits.json')) if os.path.exists('content/credits.json') else {}
only = sys.argv[1:]
for key, title in PICKS.items():
    if only and key not in only: continue
    if key in credits and os.path.exists(f'assets/img/{key}.webp') and not only: continue
    d = api({'action': 'query', 'titles': 'File:' + title, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': 1400})
    p = list(d['query']['pages'].values())[0]
    if 'imageinfo' not in p: print('MISSING', key, title); continue
    ii = p['imageinfo'][0]; md = ii.get('extmetadata', {})
    url = ii.get('thumburl') or ii['url']
    raw = subprocess.run(['curl', '-s', '-L', '-m', '60', '-A', UA, url], capture_output=True).stdout
    try:
        im = Image.open(io.BytesIO(raw)).convert('RGB')
    except Exception as e:
        print('BAD IMAGE', key, len(raw), e); time.sleep(3); continue
    if im.width > 1400: im = im.resize((1400, round(im.height * 1400 / im.width)), Image.LANCZOS)
    im.save(f'assets/img/{key}.webp', 'WEBP', quality=74)
    credits[key] = {'title': title, 'page': ii['descriptionurl'], 'artist': strip(md.get('Artist', {}).get('value')),
                    'license': strip(md.get('LicenseShortName', {}).get('value')), 'size': im.size}
    print('ok', key, im.size, credits[key]['license'], '|', credits[key]['artist'][:40])
    json.dump(credits, open('content/credits.json', 'w'), ensure_ascii=False, indent=1)
    time.sleep(4)
