#!/usr/bin/env python3
"""ツーリングプラン2026の対象エリア内ICノード集合を生成する。

入力: data/bike-courses.json（公式発表別紙・各社約款別表の区間定義）,
      public/ic-nodes.json, public/node-restrictions.json
出力: data/bike-areas.json {courseId: [node_id, ...]}

確定方式（座標近似は使わない）:
- 区間 [route_name, 始点IC名, 終点IC名, 公式表記] について、路線上のIC並び順で
  始点〜終点の間（両端含む）にあるICをエリア内とする。
- 並び順は原則 node-restrictions.json の chain + seq（同一路線の全ノードが
  同一chainの場合）。chainが分割・線形化で実順序と合わない路線は
  EXPLICIT_ORDER の明示順序表を使う（支線ICは末尾に置き、本線区間に混入させない）。
- 始点・終点が null なら、その route_name の全IC。
- 同一物理ICの別名ノード（名前＋座標完全一致、または座標完全一致で
  一方が他方の接頭辞＋区切り文字。例: 練馬/練馬・大泉）は alias として
  どちらかがエリア内なら両方をエリア内にする。
公式端点がJCTの区間は data 側でエリア内側の最寄りICに置き換えてある。
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# chain順序が実順序と合わない路線の明示順序表（IC名の並び）。
# 支線は本線の後ろに置く。本線区間の端点間には支線ICが入らない。
EXPLICIT_ORDER = {
    # 中央道: 本線（高井戸〜小牧東）の後に富士吉田線（都留〜河口湖）。
    # 富士吉田ICは東富士五湖道路側ノードのためここには無い。
    "中央道": [
        "高井戸", "調布", "稲城", "府中スマート", "国立府中", "八王子",
        "相模湖東", "相模湖", "上野原", "談合坂スマート", "大月", "勝沼",
        "一宮御坂", "笛吹八代スマート", "甲府南", "甲府昭和", "双葉スマート",
        "韮崎", "須玉", "長坂", "小淵沢", "諏訪南", "諏訪", "諏訪湖スマート",
        "伊北", "伊那", "小黒川スマート", "駒ヶ根", "駒ヶ岳スマート", "松川",
        "座光寺スマート", "飯田", "飯田山本", "園原", "神坂スマート", "中津川",
        "恵那", "瑞浪", "土岐", "多治見", "小牧東",
        # 富士吉田線
        "都留", "富士吉田西桂スマート", "河口湖",
    ],
    # 長野道: 梓川スマートが別chainのため明示。
    "長野道": [
        "岡谷", "塩尻", "塩尻北", "松本", "梓川スマート", "安曇野",
        "筑北スマート", "麻績", "姨捨スマート", "更埴",
    ],
    # 圏央道: 寒川南・寒川北・厚木PAスマート・相模原が別chainのため明示。
    "圏央道": [
        "寒川南", "寒川北", "海老名", "圏央厚木", "厚木PAスマート",
        "相模原愛川", "相模原", "高尾山", "八王子西", "あきる野", "日の出",
        "青梅", "入間", "狭山日高", "圏央鶴ヶ島", "坂戸", "川島", "桶川北本",
        "桶川加納", "白岡菖蒲", "幸手", "五霞", "境古河", "坂東", "常総",
        "つくば西スマート", "つくば中央", "つくば牛久", "牛久阿見", "阿見東",
        "稲敷", "稲敷東", "神崎", "下総", "圏央成田", "多古", "松尾横芝",
        "山武成東", "大網白里スマート", "茂原北", "茂原長柄スマート",
        "茂原長南", "市原鶴舞", "木更津東",
    ],
    # 道東道: 本別JCTで分岐。対象は千歳東〜本別〜足寄の線のみ
    # （浦幌〜釧路別保方面は対象区間が無いため表に入れない）。
    "道東道": [
        "千歳東", "追分町", "夕張", "むかわ穂別", "占冠", "トマム",
        "十勝清水", "芽室", "音更帯広", "池田", "本別", "足寄",
    ],
    # 新名神: chain線形化が支線混在で実順序と合わないため明示。
    "新名神高速道路": [
        "菰野", "鈴鹿PAスマート", "甲賀土山", "甲南", "信楽", "草津田上",
        "城陽", "八幡京田辺", "高槻", "茨木千提寺", "川西", "箕面とどろみ",
        "宝塚北スマート",
    ],
    # 山陽道: 本線の後に支線終端（神戸西・早島）。
    "山陽自動車道": [
        "神戸北", "三木東", "三木小野", "加古川北", "山陽姫路東", "山陽姫路西",
        "龍野", "龍野西", "赤穂", "備前", "和気", "山陽", "岡山",
        "吉備スマート", "倉敷", "玉島", "鴨方", "笠岡", "福山東",
        "福山SAスマート", "福山西", "尾道", "三原久井", "本郷", "河内", "高屋",
        "西条", "志和", "広島東", "広島東(都市高速)", "広島", "沼田PAスマート",
        "五日市", "宮島スマート", "廿日市", "大野", "岩国", "玖珂", "熊毛",
        "徳山東", "徳山西", "防府東", "防府西", "山口南", "宇部", "小野田",
        "埴生",
        # 支線（三木JCT〜神戸西IC、倉敷JCT〜早島IC）
        "神戸西", "早島",
    ],
    # 東九州道: スマートIC（今川・上毛・別府湾）がchain末尾に外れているため明示。
    "東九州自動車道": [
        "苅田北九州空港", "行橋", "今川スマート", "みやこ豊津", "築城", "豊前",
        "上毛スマート", "中津", "宇佐", "速見", "別府湾スマート", "別府",
        "大分", "大分光吉", "大分米良", "大分宮河内", "臼杵", "津久見", "佐伯",
        "佐伯堅田", "蒲江", "蒲江波当津", "北浦", "須美江", "北川", "延岡",
        "延岡南", "門川", "門川南スマート", "日向", "都農", "高鍋", "西都",
        "国富スマート", "宮崎", "宮崎西", "清武", "清武南", "日南北郷",
        "日南東郷", "志布志", "志布志有明", "大崎", "鹿屋串良", "野方",
        "曽於弥五郎", "末吉財部", "国分",
    ],
    # 九州道: 門司が別chainのため先頭に明示。
    "九州自動車道": [
        "門司", "新門司", "小倉東", "小倉南", "八幡", "鞍手", "宮田スマート",
        "若宮", "古賀", "福岡", "須恵スマート", "太宰府", "筑紫野",
        "小郡鳥栖南スマート", "久留米", "広川", "八女", "みやま柳川", "南関",
        "菊水", "植木", "北熊本スマート", "熊本", "益城熊本空港", "御船",
        "城南スマート", "松橋", "宇城氷川スマート", "八代", "人吉",
        "人吉球磨スマート", "えびの", "栗野", "横川", "溝辺鹿児島空港",
        "加治木", "鹿児島", "鹿児島北",
    ],
    # 名二環: 環状。名古屋南JCT〜名古屋西JCTは有松〜大治南（東・北・西回り）。
    # 千音寺南〜飛島北は名古屋西JCT〜飛島JCT側。支線（本郷・名古屋）は末尾。
    "名古屋第二環状自動車道（名二環）": [
        "有松", "鳴海", "植田", "上社南", "上社", "引山", "大森", "小幡",
        "松河戸", "勝川", "楠", "山田東", "山田西", "平田", "清洲東第一",
        "清洲東第二", "清洲西", "甚目寺北", "甚目寺南", "大治北", "大治南",
        "千音寺南", "富田", "南陽", "飛島北",
        # 支線（上社JCT〜本郷IC〜名古屋IC）
        "本郷", "名古屋",
    ],
}


def load(p):
    with open(ROOT / p, encoding="utf-8") as f:
        return json.load(f)


def route_order(route, route_nodes, restrictions, problems):
    """路線上のIC並び順（node_id列）を返す。"""
    by_name = {}
    for r in route_nodes:
        by_name.setdefault(r[1], []).append(r[0])
    if route in EXPLICIT_ORDER:
        order = []
        for name in EXPLICIT_ORDER[route]:
            ids = by_name.get(name, [])
            if len(ids) != 1:
                problems.append(f"明示順序表: {route} {name} -> {ids}")
                continue
            order.append(ids[0])
        missing = [r[1] for r in route_nodes if r[0] not in set(order)]
        # 道東道の浦幌〜釧路別保方面は対象区間が無く意図的に表へ入れていない
        if missing and route != "道東道":
            problems.append(f"明示順序表に無いIC: {route} {missing}")
        return order
    chains = {restrictions[r[0]][0] for r in route_nodes if r[0] in restrictions}
    if len(chains) != 1 or any(r[0] not in restrictions for r in route_nodes):
        problems.append(f"chain一意でない路線（明示順序表が必要）: {route} {chains}")
        return [r[0] for r in route_nodes]
    return [r[0] for r in sorted(route_nodes, key=lambda r: restrictions[r[0]][1])]


def alias_groups(ic_nodes):
    """同一物理ICの別名ノード群。座標完全一致かつ名前一致、
    または一方が他方の接頭辞で次が区切り文字（・/(）の場合。"""
    by_coord = {}
    for r in ic_nodes:
        by_coord.setdefault((r[4], r[5]), []).append(r)
    groups = []
    for rows in by_coord.values():
        if len(rows) < 2:
            continue
        # 名前で連結成分を作る
        parent = {r[0]: r[0] for r in rows}

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for i, a in enumerate(rows):
            for b in rows[i + 1:]:
                na, nb = a[1], b[1]
                same = na == nb
                prefix = (
                    (nb.startswith(na) and nb[len(na):len(na) + 1] in "・(")
                    or (na.startswith(nb) and na[len(nb):len(nb) + 1] in "・(")
                )
                if same or prefix:
                    parent[find(a[0])] = find(b[0])
        comp = {}
        for r in rows:
            comp.setdefault(find(r[0]), []).append(r[0])
        groups.extend(v for v in comp.values() if len(v) > 1)
    return groups


def main():
    courses = load("data/bike-courses.json")["courses"]
    ic_nodes = load("public/ic-nodes.json")
    restrictions = load("public/node-restrictions.json")["nodes"]
    node_by_id = {r[0]: r for r in ic_nodes}
    by_route = {}
    for row in ic_nodes:
        by_route.setdefault(row[2], []).append(row)

    problems = []
    orders = {}
    for course in courses:
        for route, _s, _e, _o in course["segments"]:
            if route and route not in orders:
                if route not in by_route:
                    problems.append(f"route_name不明 {route}")
                    orders[route] = []
                else:
                    orders[route] = route_order(
                        route, by_route[route], restrictions, problems
                    )

    aliases = alias_groups(ic_nodes)
    alias_of = {}
    for group in aliases:
        for nid in group:
            alias_of.setdefault(nid, set()).update(group)

    out = {}
    for course in courses:
        members = set()
        for route, start, end, official in course["segments"]:
            if route is None:
                problems.append(f"course {course['id']}: 未対応区間 {official}")
                continue
            order = orders[route]
            if start is None and end is None:
                picked = [r[0] for r in by_route[route]]
            else:
                pos = {node_by_id[nid][1]: i for i, nid in enumerate(order)}
                # 同名ノードが路線内に複数ある場合は全位置を対象にする
                starts = [i for i, nid in enumerate(order)
                          if node_by_id[nid][1] == start]
                ends = [i for i, nid in enumerate(order)
                        if node_by_id[nid][1] == end]
                if not starts or not ends:
                    problems.append(
                        f"course {course['id']}: 端点解決失敗 {official} "
                        f"start={start} end={end}"
                    )
                    continue
                lo = min(min(starts), min(ends))
                hi = max(max(starts), max(ends))
                picked = order[lo:hi + 1]
            members.update(picked)
            print(f"course {course['id']:2d} {official}: {len(picked)} IC")
        # alias展開
        expanded = set(members)
        for nid in members:
            expanded.update(alias_of.get(nid, ()))
        added = expanded - members
        if added:
            print(f"course {course['id']:2d} alias追加: "
                  f"{sorted(node_by_id[n][1] + '/' + node_by_id[n][2] for n in added)}")
        out[str(course["id"])] = sorted(expanded)
        print(f"== course {course['id']} {course['name']}: 合計 {len(expanded)} IC")

    with open(ROOT / "data/bike-areas.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    # 料金APIの通過IC列は ic-nodes と別体系の node_id（SUPP-* 等）を返すことが
    # あるため、境界IC判定を座標でも引けるよう [lat, lon, node_id] も出す。
    coords = {
        cid: [[node_by_id[nid][4], node_by_id[nid][5], nid] for nid in ids]
        for cid, ids in out.items()
    }
    with open(ROOT / "data/bike-area-coords.json", "w", encoding="utf-8") as f:
        json.dump(coords, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print("\n--- problems ---")
    for p in problems:
        print(p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
