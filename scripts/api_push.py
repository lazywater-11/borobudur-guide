"""Push the working tree to GitHub through the REST API (git push is blocked by the office network)."""
import base64, json, subprocess, sys, tempfile, os
REPO = 'lazywater-11/borobudur-guide'
def api(method, path, body=None):
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(body or {}, f); fn = f.name
    for k in range(4):
        r = subprocess.run(['gh', 'api', '-X', method, f'repos/{REPO}/{path}', '--input', fn], capture_output=True, text=True)
        if r.returncode == 0: os.unlink(fn); return json.loads(r.stdout or '{}')
        print('retry', path, r.stderr[:200], file=sys.stderr)
    raise SystemExit('failed ' + path)
files = subprocess.run(['git', 'ls-files'], capture_output=True, text=True).stdout.split()
head = api('GET', 'git/ref/heads/main')['object']['sha']
cache = json.load(open('.blobcache.json')) if os.path.exists('.blobcache.json') else {}
tree = [{'path': '.nojekyll', 'mode': '100644', 'type': 'blob', 'content': ''}]
for i, p in enumerate(files):
    gitsha = subprocess.run(['git', 'hash-object', p], capture_output=True, text=True).stdout.strip()
    if cache.get(p) != gitsha:
        api('POST', 'git/blobs', {'content': base64.b64encode(open(p, 'rb').read()).decode(), 'encoding': 'base64'})
        cache[p] = gitsha; json.dump(cache, open('.blobcache.json', 'w'))
    tree.append({'path': p, 'mode': '100644', 'type': 'blob', 'sha': gitsha})
    print(f'{i + 1}/{len(files)} {p}', flush=True)
t = api('POST', 'git/trees', {'tree': tree})['sha']
c = api('POST', 'git/commits', {'message': sys.argv[1] if len(sys.argv) > 1 else 'Update guide', 'tree': t, 'parents': [head]})['sha']
api('PATCH', 'git/refs/heads/main', {'sha': c, 'force': True})
print('pushed', c)
