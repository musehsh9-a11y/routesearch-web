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
    OUT.write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"sapa pages={len(rows)} slug collisions=0 -> {OUT}")


if __name__ == "__main__":
    main()
