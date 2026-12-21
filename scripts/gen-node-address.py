import json, urllib.request, re, concurrent.futures, time, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
nodes = json.load(open('public/ic-nodes.json'))
muni_js = urllib.request.urlopen('https://maps.gsi.go.jp/js/muni.js').read().decode()
muni = {}
for code, val in re.findall(r'GSI\.MUNI_ARRAY\["(\d+)"\] = \'([^\']+)\'', muni_js):
    parts = val.split(',')
    if len(parts) >= 4:
        muni[code.zfill(5)] = parts[1] + parts[3]
print('muni', len(muni), 'nodes', len(nodes), flush=True)

def fetch(n):
    url = f"https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat={n[4]}&lon={n[5]}"
    for attempt in range(3):
        try:
            d = json.load(urllib.request.urlopen(url, timeout=10))
            cd = d['results']['muniCd'].zfill(5)
            return n[0], muni.get(cd)
        except Exception:
            time.sleep(1)
    return n[0], None

out = {}
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    for i, (nid, addr) in enumerate(ex.map(fetch, nodes)):
        if addr:
            out[nid] = addr
        if i % 500 == 0:
            print(i, len(out), flush=True)
print('got', len(out), '/', len(nodes), flush=True)
json.dump(out, open('public/node-address.json', 'w'), ensure_ascii=False)
for n in nodes:
    if n[1] == '沼田':
        print(n[0], n[2], out.get(n[0]))
