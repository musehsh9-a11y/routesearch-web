import json,csv
n=json.load(open('/home/hatch/workspace/routesearch-main/api/data/nodes.json'))['nodes']
coords={x['id']:[round(x['lat'],5),round(x['lon'],5)] for x in n if x.get('lat') is not None}
rn={}
for r in csv.DictReader(open('/home/hatch/workspace/routesearch-main/m6_all_groups/integrated/routes.csv')):
    if r['name_common']: rn[r['route_id']]=r['name_common']
for x in n: rn[x['route']]=x['route_name']
m={x['key']:json.loads(x['value']) for x in json.load(open('/home/hatch/workspace/routesearch-main/api/data/kv_meta.json'))}
f=m['M:fixed']
for k,v in f['networks'].items(): rn[k]=v['name']
for k,v in f['pair_networks'].items(): rn[k]=v['name']
# 2026-12-20 公式照合の修正（kv_meta側の旧称・括弧幅差を上書き）
rn['KEINAWA']='京奈和自動車道'  # 旧称「京奈道路」
rn['SANIN_KINKI']='山陰近畿自動車道'  # 「（宮津与謝道路）」は路線拡張で誤りになるため外す
rn={k:v.replace('(','（').replace(')','）') for k,v in rn.items()}
out={'version':'2026-12-17.59','coords':coords,'routeNames':rn}
json.dump(out,open('/home/hatch/workspace/routesearch-web/public/node-meta.json','w'),ensure_ascii=False,separators=(',',':'))
import os; print(os.path.getsize('/home/hatch/workspace/routesearch-web/public/node-meta.json'), len(coords), len(rn))
