#!/usr/bin/env python3
"""SA・PA詳細ページ用データを生成する。

入力: ~/workspace/sapa-data/data/sapa.json（918件、月次再取得の正本）
出力: data/sapa.json（slug付き。app/sapa/ が読む）

slug は「名前-方向」の日本語slug（方向なしは名前のみ）。
名前+方向で一意であることを機械確認し、衝突があれば失敗する。
データ更新時はこのスクリプトの後に scripts/gen-traffic-sapa.py も実行すること
（地図ポップアップの詳細URLがslugに依存するため）。
"""
import json
import re
from pathlib import Path

HOME = Path.home()
SRC = HOME / "workspace/sapa-data/data/sapa.json"
OUT = Path(__file__).resolve().parent.parent / "data/sapa.json"


# 店舗データのゴミ文言掃除（公式サイトの誘導文言・記号接頭辞・TEL混入）。
# 元データは触らず、生成時に落とす。件数は実行時に表示する。
CLEAN_COUNTS = {}


def _count(key, n=1):
    CLEAN_COUNTS[key] = CLEAN_COUNTS.get(key, 0) + n


def clean_name(name):
    cleaned = re.sub(r"^\s*[■□●○◆◇★☆▶►]+\s*", "", name or "")
    if cleaned != name:
        _count("name_symbol_prefix")
    return cleaned


def clean_hours(hours):
    if not hours:
        return hours
    h = hours
    h, n = re.subn(r"おすすめ[^ ]*紹介\s*こちらをタップ♪?\s*", "", h)
    _count("hours_recommend_tap", n)
    h, n = re.subn(r"(?:※)?販売価格[:：].*?お尋ねください。\s*", "", h)
    _count("hours_price_note", n)
    h, n = re.subn(r"-->\s*", "", h)
    _count("hours_html_comment", n)
    # お詫び・お願い文（営業情報ではない長文）
    h, n = re.subn(r"[^。]*(?:おかけいたします|よろしくお願い申し上げます|ご理解ご協力)[^。]*。\s*", "", h)
    _count("hours_apology_sentence", n)
    h, n = re.subn(r"\s*TEL[:：]?\s*[0-9０-９\-ー]+(?:\(※\))?", "", h)
    _count("hours_tel", n)
    h = re.sub(r"\s+", " ", h).strip(" ・")
    # 営業時間でない長文（キャッシュレス対象店舗一覧・スマートIC説明等）は落とす。
    # 時間パターンを含むものと短い注記（冬季休止等）は残す。
    if len(h) > 60 and not re.search(r"\d{1,2}:\d{2}|\d{1,2}時|24時間|24H", h):
        _count("hours_not_hours_long")
        return None
    if not h:
        _count("hours_became_empty")
        return None
    return h


def slug_of(row):
    base = row["name"]
    if row.get("direction"):
        base = f"{base}-{row['direction']}"
    # URLに使えない文字を除去（括弧・空白・スラッシュ等）
    return re.sub(r"[()（）\s/・]", "", base)


def main():
    rows = json.loads(SRC.read_text(encoding="utf-8"))
    seen = {}
    for row in rows:
        slug = slug_of(row)
        assert slug not in seen, f"slug collision: {slug} ({seen.get(slug)} / {row['name']})"
        seen[slug] = row["name"]
        row["slug"] = slug
        for shop in row.get("shops", []):
            shop["name"] = clean_name(shop.get("name"))
            shop["hours"] = clean_hours(shop.get("hours"))
        fac = row.get("facilities") or {}
        if fac.get("gas_station_hours"):
            fac["gas_station_hours"] = clean_hours(fac["gas_station_hours"])
    OUT.write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"sapa pages={len(rows)} slug collisions=0 -> {OUT}")
    print("cleaned:", CLEAN_COUNTS)


if __name__ == "__main__":
    main()
