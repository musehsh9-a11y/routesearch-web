#!/usr/bin/env python3
"""アプリ埋め込み（?app=1）用 SA・PA詳細JSONを生成する。

入力: data/sapa.json（scripts/gen-sapa-data.py 生成、公式情報の事実のみ）
出力: public/sapa-detail.json
  { slug: {name, type, route, direction, prefecture, address, operator,
           checked_date, facilities, fees, parking, prev_ic, next_ic,
           shops: [[name, category, hours], ...],
           neighbors: [prevName|null, nextName|null],
           prev_sapa?, next_sapa?, facility_hours?} }

trafficページのappモードで、ポップアップの「詳細を見る」から
アプリ内シート表示に使う（Webの詳細ページへ遷移させないため）。
公式URL・出典メモは含めない。記載がない項目はそのまま null / 空で出し、
画面側で表示しない。
隣のSA・PAは同一路線・同一方向のデータ順（公式掲載順＝地理順）から取る。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAPA = ROOT / "data/sapa.json"
OUT = ROOT / "public/sapa-detail.json"


def main():
    rows = json.loads(SAPA.read_text(encoding="utf-8"))

    groups = {}
    for row in rows:
        groups.setdefault((row["route"], row["direction"]), []).append(row)

    out = {}
    for row in rows:
        group = groups[(row["route"], row["direction"])]
        i = next(j for j, x in enumerate(group) if x["slug"] == row["slug"])
        prev = group[i - 1] if i > 0 else None
        nxt = group[i + 1] if i + 1 < len(group) else None

        entry = {
            "name": row["name"],
            "type": row["type"],
            "route": row["route"],
            "direction": row["direction"],
            "prefecture": row["prefecture"],
            "address": row["address"],
            "operator": row["operator"],
            "checked_date": row["checked_date"],
            "facilities": row["facilities"],
            "fees": row["fees"],
            "parking": row["parking"],
            "prev_ic": row["prev_ic"],
            "next_ic": row["next_ic"],
            "shops": [
                [s.get("name"), s.get("category"), s.get("hours")]
                for s in row.get("shops") or []
            ],
            "neighbors": [
                prev["name"] if prev else None,
                nxt["name"] if nxt else None,
            ],
        }
        # 一部事業者のみ公式掲載がある項目。ある場合だけ含める。
        for key in ("prev_sapa", "next_sapa", "facility_hours"):
            if row.get(key):
                entry[key] = row[key]
        out[row["slug"]] = entry

    OUT.write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"sapa detail total={len(out)} bytes={OUT.stat().st_size}")


if __name__ == "__main__":
    main()
