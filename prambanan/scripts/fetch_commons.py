"""Download chosen Wikimedia Commons images (thumb ~1400px) as webp + record author/licence in content/credits.json."""
import json, re, subprocess, sys, time, urllib.parse, io, os
from PIL import Image

UA = 'BorobudurGuideBuilder/1.0 (personal offline guide)'
PICKS = {
 'panorama':   'Prambanan temple, Central Java, Indonesia, 20220818 1311 9139.jpg',
 'complex':    'Prambanan Complex 1.jpg',
 'complex2':   'Yogyakarta Indonesia Prambanan-temple-complex-02.jpg',
 'garuda_t':   'Yogyakarta Indonesia Prambanan-temple-complex-08.jpg',
 'shiva_t':    'Prambanan Shiva Temple.jpg',
 'damage2006': 'Prambanan 2006 Damage.jpg',
 'shiva':      'Shiva temple Prambanan 2017-08-02 (4).jpg',
 'durga':      'Durga Mahisasuramardini Prambanan.jpg',
 'durga_old':  'COLLECTIE TROPENMUSEUM Beeld van Durga die de demon Mahishasura verslaat op de Candi Lara Jonggrang oftewel het Prambanan tempelcomplex TMnr 10016202.jpg',
 'ganesha':    'Prambanan-ganesha.jpg',
 'agastya':    'Shiva temple Prambanan 2017-08-02 (5).jpg',
 'nandi':      'Candi Prambanan - 125 Statues on Nandi Temple (12041752533).jpg',
 'nandi_old':  'KITLV 40179 - Kassian Céphas - Nandi in Nandi temple of Prambanan Tjandi - 1889-1890.tif',
 'ram17':      'Candi Prambanan - 017 Ramayana Relief, Siva Temple (12043046146).jpg',
 'ram18':      'Candi Prambanan - 018 Ramayana Relief, Siva Temple (12041689593).jpg',
 'ram9':       'Ramayana Prambanan 9.jpg',
 'ram10':      'Ramayana Prambanan 10.jpg',
 'hanuman':    'Relief on Prambanan - Hanuman meeting Sita, Pentas Ramajana, p33.jpg',
 'ram_t':      'COLLECTIE TROPENMUSEUM Reliëf op de aan Shiva gewijde tempel op de Candi Lara Jonggrang oftewel het Prambanan tempelcomplex TMnr 10016184.jpg',
 'kalpataru':  'Candi Prambanan - 041 Kalpataru and Kinnara (12041745124).jpg',
 'krishna':    'Krishnayana, Prambanan 1077.jpg',
 'sewu':       'Candi Sewu viewed from the south, 23 November 2013.jpg',
 'dvarapala':  'Dvarapala statue, Candi Sewu, Central Java, Indonesia, 20220818 1345 9216.jpg',
 'old_dig':    'COLLECTIE TROPENMUSEUM Opgegraven Garuda reliëfs op de Candi Lara Jonggrang oftewel het Prambanan tempelcomplex TMnr 10016166.jpg',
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
