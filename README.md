# 高速料金計算 Web版

RouteSearch本番APIを使った高速料金計算のWeb版。Next.js（静的書き出し）+ 本物のshadcn/ui（nova）+ 青系テーマ（アプリ配色）。

- 料金計算: 出発・経由・到着IC、車種、出発日時、燃費・ガソリン価格・人数
- SEO: 主要32IC同士の区間ページ（`app/route/[pair]`）とIC別料金一覧（`app/ic/[slug]`）を静的生成
- 区間データ: `node scripts/fetch-pairs.mjs` で本番APIから取得し `data/pairs.json` に保存（再実行で続きから）
- 配信: Cloudflare Workers（静的アセット + `/api/*` を本番APIへプロキシ）
- デプロイ: mainへのpushでGitHub Actionsが `wrangler deploy`
