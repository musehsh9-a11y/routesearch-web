#!/usr/bin/env python3
"""traffic-map-data.json の sapa 座標に設備データを結合する。

入力:
  ~/workspace/sapa-data/traffic/sapa_coords.json  (座標909件、路線・方向付き)
  data/sapa.json                                  (設備918件、slug付き。
                                                   scripts/gen-sapa-data.py で生成)
出力:
  public/traffic-map-data.json の sapa を
  [lon, lat, name, type, [route, facilityMask, parkingLarge, parkingSmall,
                          gasStationHours, detailPath]]
  に差し替える。detailPath は自サイトの詳細ページ /sapa/<slug>/。
  network / nodes はそのまま保持する。

facilityMask のビット順は components/traffic-app.tsx の SAPA_FACILITIES と一致させる。
方向はOSM名称照合で確実に特定できない場合があるため出力に含めない
（画面でも上下線を断定表示しない）。
"""
import json
from pathlib import Path

HOME = Path.home()
COORDS = HOME / "workspace/sapa-data/traffic/sapa_coords.json"
SAPA = Path(__file__).resolve().parent.parent / "data/sapa.json"
OUT = Path(__file__).resolve().parent.parent / "public/traffic-map-data.json"

# ビット順: traffic-app.tsx の SAPA_FACILITIES と同じ
FACILITY_KEYS = [
    "fuel",         # 給油
    "ev",           # EV充電
    "shower",       # シャワー
    "food24h",      # 24時間食事
    "dog_run",      # ドッグラン
    "lodging",      # 宿泊
    "convenience",  # コンビニ
    "restaurant",   # レストラン（food_court含む）
    "shop24h",      # 24時間売店
]


def facility_mask(facilities):
    mask = 0
    for i, key in enumerate(FACILITY_KEYS):
        value = facilities.get(key)
        if key == "restaurant":
            value = bool(value) or bool(facilities.get("food_court"))
        if value is True:
            mask |= 1 << i
    return mask


def main():
    coords = json.loads(COORDS.read_text(encoding="utf-8"))["items"]
    sapa = json.loads(SAPA.read_text(encoding="utf-8"))
    index = {}
    for row in sapa:
        key = (row["name"], row["type"], row["route"], row["direction"])
        assert key not in index, f"duplicate key: {key}"
        index[key] = row

    entries = []
    missed = []
    for c in coords:
        row = index.get((c["name"], c["type"], c["route"], c["direction"]))
        if row is None:
            missed.append(c)
            entries.append([c["lon"], c["lat"], c["name"], c["type"], None])
            continue
        parking = row.get("parking") or {}
        entries.append([
            c["lon"],
            c["lat"],
            c["name"],
            c["type"],
            [
                row.get("route"),
                facility_mask(row.get("facilities") or {}),
                parking.get("large"),
                parking.get("small"),
                (row.get("facilities") or {}).get("gas_station_hours"),
                f"/sapa/{row['slug']}/",
            ],
        ])

    data = json.loads(OUT.read_text(encoding="utf-8"))
    data["sapa"] = entries
    OUT.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"sapa total={len(entries)} joined={len(entries) - len(missed)} missed={len(missed)}")
    for i, key in enumerate(FACILITY_KEYS):
        n = sum(1 for e in entries if e[4] and e[4][1] & (1 << i))
        print(f"  {key}: {n}")


if __name__ == "__main__":
    main()
