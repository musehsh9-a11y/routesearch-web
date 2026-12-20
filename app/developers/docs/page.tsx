import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { ApiPlayground } from "@/components/api-playground"

export const metadata: Metadata = {
  title: "高速料金API ドキュメント",
  description:
    "高速料金APIのエンドポイント、パラメータ、レスポンス、エラー、レート制限の仕様。料金計算とIC検索の2エンドポイントを提供しています。",
  alternates: { canonical: "/developers/docs/" },
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="border-l-4 border-primary pl-2.5 text-lg font-extrabold text-[#0f2a52]">
      {children}
    </h2>
  )
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-[#0f2a52] p-4 text-xs leading-relaxed text-slate-100">
      {children}
    </pre>
  )
}

function Table({
  head,
  rows,
}: {
  head: string[]
  rows: string[][]
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[560px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-bold text-slate-900">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.join("|")} className="border-b border-slate-100 last:border-0">
              {r.map((c, i) => (
                <td key={i} className="px-3 py-2 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function ApiDocsPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-4xl flex-col gap-10 px-4 pb-14 pt-8 text-sm leading-relaxed text-slate-700">
        <section className="flex flex-col gap-3">
          <p className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            提供中（仕様は変更される場合があります）
          </p>
          <h1 className="text-2xl font-extrabold text-[#0f2a52]">
            高速料金API ドキュメント
          </h1>
          <p>
            ベースURL：<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">https://kosoku-ryokin.com/api/v1</code>
          </p>
          <p>
            すべてのリクエストにAPIキーをBearerトークンとして付けます。
            キーは<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">kr_live_…</code>形式で、<Link href="/developers/" className="font-bold text-primary hover:underline">案内ページ</Link>のフォームから発行できます。
            キーはサーバー側でのみ使い、ブラウザやモバイルアプリに埋め込まないでください。
          </p>
          <Code>{`Authorization: Bearer kr_live_...`}</Code>
          <p className="rounded-lg border border-slate-200 bg-white p-4">
            <span className="font-bold text-slate-900">AIに渡す用：</span>
            ChatGPTやClaudeに仕様を渡してコードを書かせる場合は、
            <a href="/llms.txt" className="font-bold text-primary hover:underline">
              llms.txt
            </a>
            （仕様まとめ）と
            <a href="/openapi.json" className="font-bold text-primary hover:underline">
              openapi.json
            </a>
            （OpenAPI 3.1、ChatGPTのActions／GPTsやSwagger UI、Postmanにそのままインポート可）をどうぞ。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <H2>プレイグラウンド</H2>
          <ApiPlayground />
        </section>

        <section className="flex flex-col gap-4">
          <H2>料金計算 GET /api/v1/fare</H2>
          <p>
            出発地と目的地の<strong>緯度経度</strong>を渡すだけで、最寄りICを自動で解決して
            高速料金・距離・所要時間を返します。IC名（例：東京）やnode_idでも指定できます。
          </p>
          <Code>{`curl "https://kosoku-ryokin.com/api/v1/fare?from=35.6812,139.7671&to=34.7025,135.4959" \\
  -H "Authorization: Bearer kr_live_..."`}</Code>
          <Table
            head={["パラメータ", "必須", "説明"]}
            rows={[
              ["from", "必須", "出発地。緯度経度（35.6812,139.7671）、IC名（東京）、node_id（TOMEI-01）のいずれか"],
              ["to", "必須", "目的地。形式はfromと同じ"],
              ["via", "任意", "経由地。複数はセミコロン区切り（例：35.1709,136.8815;34.9560,135.7515）"],
              ["vehicle", "任意", "車種。軽自動車／普通車（既定）／中型車／大型車／特大車。英語（ordinary等）も可"],
              ["departure", "任意", "出発日時（例：2026-12-20 10:00）。省略時は現在時刻。深夜・休日割引の判定に使います"],
              ["details", "任意", "fullを付けると道路ごとの内訳（breakdown）、通過IC一覧（passed、座標つき）、通過ICの座標列（geometry）も返します"],
            ]}
          />
          <p className="font-bold text-slate-900">レスポンス例（東京駅→大阪駅・普通車・2026-12-20 10:00出発）</p>
          <Code>{`{
  "from": {
    "input": "35.6812,139.7671",
    "ic": { "node_id": "STN-013", "name": "八重洲", "route_name": "八重洲線" },
    "distance_to_ic_km": 0.2
  },
  "to": {
    "input": "34.7025,135.4959",
    "ic": { "node_id": "HSN-102", "name": "梅田", "route_name": "11号池田線" },
    "distance_to_ic_km": 0.8
  },
  "vehicle_class": "ordinary",
  "departure": "2026-12-20T10:00:00+09:00",
  "distance_km": 510.9,
  "duration_min": 365,
  "toll": {
    "normal": 14560,
    "etc": 13040,
    "midnight": 9370,
    "holiday": null,
    "applied": 13040,
    "discount": null
  },
  "route": "首都高速道路 → 東名高速道路 → 新東名高速道路 → 伊勢湾岸道 → …",
  "data_version": "2026-12-17.59"
}`}</Code>
          <Table
            head={["フィールド", "説明"]}
            rows={[
              ["from / to", "入力値、解決された最寄りIC、そこまでの直線距離（km）"],
              ["distance_km / duration_min", "高速道路の走行距離と所要時間の目安"],
              ["toll.normal / etc", "通常料金／ETC料金（円）。算出できない場合はnull"],
              ["toll.midnight / holiday", "深夜割引／休日割引を適用した場合のETC料金（円）。対象外の場合はnull"],
              ["toll.applied / discount", "出発日時に実際に適用されるETC料金と、適用された割引名（なければnull）"],
              ["route", "経路の道路名の並び"],
              ["data_version", "料金データの版。改定時はこの値が変わります"],
            ]}
          />
          <p className="text-xs text-slate-500">
            ※レスポンス例は2026-12-19時点の実データ（routeは途中まで表示）。実際の値は区間・日時・料金改定で変わります。
            同名のICが離れた場所に複数ある場合は、候補一覧つきの400エラーを返します。その場合は緯度経度かnode_idで指定してください。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <H2>IC検索 GET /api/v1/nodes</H2>
          <p>IC名の一部から候補を検索し、料金計算に使うnode_idを取得します。IC名はひらがな・カタカナの読みでも検索できます（例：とうきょう、スイタ）。</p>
          <Table
            head={["パラメータ", "必須", "説明"]}
            rows={[["q", "必須", "検索文字列（IC名の一部。例：名古屋）"]]}
          />
          <Code>{`curl "https://kosoku-ryokin.com/api/v1/nodes?q=%E5%90%8D%E5%8F%A4%E5%B1%8B" \\
  -H "Authorization: Bearer kr_live_..."`}</Code>
          <p>
            レスポンスは<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">{"{ \"nodes\": [...] }"}</code>形式で、各要素にnode_id、名称、路線、事業者、種別（IC／スマートIC等）、
            緯度・経度（取得できる場合）を含みます。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <H2>MCPサーバー POST /mcp</H2>
          <p>
            Claude（claude.aiカスタムコネクタ）・Claude Code・CursorなどのMCPクライアントから、
            URL指定で接続できるリモートMCPサーバー（Streamable HTTP、ステートレス）です。
            エンドポイントは<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">https://kosoku-ryokin.com/mcp</code>です。
          </p>
          <Table
            head={["ツール", "説明"]}
            rows={[
              ["get_highway_toll", "高速料金計算。from / to（緯度経度推奨、IC名・node_idも可）、via、vehicle、departure、detailsを受け取り、料金・距離・経路をJSONで返します"],
              ["search_interchange", "IC検索。q（IC名の一部）から候補のnode_id・名称・路線・座標を返します"],
            ]}
          />
          <p className="font-bold text-slate-900">Claude Code</p>
          <Code>{`claude mcp add --transport http kosoku-ryokin https://kosoku-ryokin.com/mcp \\
  --header "Authorization: Bearer kr_live_..."`}</Code>
          <p className="font-bold text-slate-900">Cursor（mcp.json）</p>
          <Code>{`{
  "mcpServers": {
    "kosoku-ryokin": {
      "url": "https://kosoku-ryokin.com/mcp",
      "headers": { "Authorization": "Bearer kr_live_..." }
    }
  }
}`}</Code>
          <p>
            <span className="font-bold text-slate-900">claude.ai：</span>
            設定 → コネクタ → カスタムコネクタを追加、で
            <code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">https://kosoku-ryokin.com/mcp</code>
            を入力してください。
          </p>
          <ul className="list-disc pl-5">
            <li>APIキーなしでも接続でき、お試しとして5回/分まで使えます（月間カウントなし）。</li>
            <li>APIキーを<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">Authorization: Bearer kr_live_…</code>ヘッダーで渡すと、契約プランの分間レート制限・月間上限が適用され、利用量はREST APIと合算でカウントされます（正常応答と区間なしのみ）。</li>
            <li>対応プロトコルはMCP 2025-06-18 / 2025-03-26 / 2024-11-05。セッションは持たず、単一POSTで完結します。</li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <H2>エラー</H2>
          <Table
            head={["ステータス", "意味", "対処"]}
            rows={[
              ["400", "パラメータ不正（必須項目の不足、車種・日時の形式誤り）", "パラメータを確認してください"],
              ["401", "APIキーがない、または無効", "Authorizationヘッダーを確認してください"],
              ["403", "契約が停止中、またはプラン上限到達", "プランと利用量を確認してください"],
              ["404", "区間の料金データが見つからない（接続していない区間など）", "ICの組み合わせを確認してください"],
              ["429", "レート制限超過", "1分待って再試行してください"],
              ["500", "サーバー側のエラー", "時間をおいて再試行してください。課金対象にはしません"],
            ]}
          />
        </section>

        <section className="flex flex-col gap-4">
          <H2>利用量・レート制限</H2>
          <ul className="list-disc pl-5">
            <li>プランごとの月間リクエスト上限と分間レート制限は、<Link href="/developers/" className="font-bold text-primary hover:underline">料金プラン</Link>をご覧ください。</li>
            <li>課金対象は、料金計算・IC検索へのリクエストのうち、正常応答（200）と区間なし（404）です。認証エラー・パラメータ不正・サーバーエラーは数えません。</li>
            <li>上限到達時は停止（403）します。超過課金はProプランのみで、有効化した場合のみ従量で継続します。他のプランは超過分を請求しません。</li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <H2>JavaScript例</H2>
          <Code>{`const res = await fetch(
  "https://kosoku-ryokin.com/api/v1/fare?" +
    new URLSearchParams({
      from: "35.6812,139.7671", // 東京駅
      to: "34.7025,135.4959", // 大阪駅
    }),
  { headers: { Authorization: \`Bearer \${process.env.KOSOKU_API_KEY}\` } },
)
const data = await res.json()
console.log(data.toll.applied) // 適用ETC料金（円）`}</Code>
          <p>
            料金プランについては
            <Link href="/developers/" className="font-bold text-primary hover:underline">
              高速料金APIの案内ページ
            </Link>
            をご覧ください。
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
