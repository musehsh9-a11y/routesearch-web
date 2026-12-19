import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { ApiPlayground } from "@/components/api-playground"

export const metadata: Metadata = {
  title: "高速料金API ドキュメント（提供準備中）",
  description:
    "高速料金APIのエンドポイント、パラメータ、レスポンス、エラー、レート制限の仕様。料金計算とIC検索の2エンドポイントを提供予定です。",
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
            提供準備中（仕様は変更される場合があります）
          </p>
          <h1 className="text-2xl font-extrabold text-[#0f2a52]">
            高速料金API ドキュメント
          </h1>
          <p>
            ベースURL（予定）：<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">https://api.kosoku-ryokin.com/v1</code>
          </p>
          <p>
            すべてのリクエストにAPIキーをBearerトークンとして付けます。
            キーは本番用（<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">kr_live_…</code>）と
            テスト用（<code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">kr_test_…</code>）を分けて発行する予定です。
            キーはサーバー側でのみ使い、ブラウザやモバイルアプリに埋め込まないでください。
          </p>
          <Code>{`Authorization: Bearer kr_live_...`}</Code>
          <p>
            仕様はOpenAPI形式でも公開しています：
            <a href="/openapi.json" className="font-bold text-primary hover:underline">
              openapi.json
            </a>
            （Swagger UIやPostmanにそのまま読み込めます）
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <H2>プレイグラウンド</H2>
          <ApiPlayground />
        </section>

        <section className="flex flex-col gap-4">
          <H2>料金計算 GET /v1/fare</H2>
          <p>出発ICから到着ICまでの高速料金・距離・経路内訳を返します。</p>
          <Table
            head={["パラメータ", "必須", "説明"]}
            rows={[
              ["from", "必須", "出発ICのnode_id（IC検索で取得）"],
              ["to", "必須", "到着ICのnode_id"],
              ["class", "任意", "車種。light（軽自動車）/ ordinary（普通車・既定）/ medium（中型車）/ large（大型車）/ extra_large（特大車）"],
              ["departure", "任意", "出発日時（ISO 8601、例 2026-12-20T10:00:00+09:00）。深夜・休日割引の適用判定に使います。省略時は割引判定なし"],
            ]}
          />
          <Code>{`curl "https://api.kosoku-ryokin.com/v1/fare?from=TOMEI-01&to=TOMEI-30&class=ordinary&departure=2026-12-20T10:00:00%2B09:00" \\
  -H "Authorization: Bearer kr_live_..."`}</Code>
          <p className="font-bold text-slate-900">レスポンス例（東京IC→名古屋IC・普通車）</p>
          <Code>{`{
  "from": { "node_id": "TOMEI-01", "name": "東京", "route": "TOMEI", "company": "NEXCO_CENTRAL" },
  "to":   { "node_id": "TOMEI-30", "name": "名古屋", "route": "TOMEI", "company": "NEXCO_CENTRAL" },
  "class": "ordinary",
  "distance_km": 317.7,
  "fares": { "normal": 7310, "etc": 7310, "midnight": 5120, "holiday": 5400 },
  "conditions": { "departure": "2026-12-20T10:00:00+09:00", "is_holiday": true, "is_midnight_window": false },
  "applied": { "etc": 5400, "basis": "holiday" },
  "breakdown": [
    { "route_id": "TOMEI", "route_name": "東名高速道路", "company_id": "NEXCO_CENTRAL", "km": 142.9, "fare_share": 3460 },
    { "route_id": "SHIN_TOMEI", "route_name": "新東名高速道路", "company_id": "NEXCO_CENTRAL", "km": 166.4, "fare_share": 3740 },
    { "route_id": "ISEWANGAN", "route_name": "伊勢湾岸道", "company_id": "NEXCO_CENTRAL", "km": 5.0, "fare_share": 110 }
  ],
  "passed": [ { "node_id": "TOMEI-01", "name": "東京" }, { "node_id": "TOMEI-02", "name": "東名川崎" } ],
  "data_version": "2026-12-17.59"
}`}</Code>
          <Table
            head={["フィールド", "説明"]}
            rows={[
              ["distance_km", "走行距離（km）。取得できない場合はnull"],
              ["fares.normal / etc", "通常料金／ETC料金（円）。算出できない場合はnull"],
              ["fares.midnight / holiday", "深夜割引／休日割引を適用した場合のETC料金（円）。対象外の場合はnull"],
              ["conditions", "出発日時の判定結果（休日か、深夜割引の時間帯か）"],
              ["applied.etc / basis", "出発日時に実際に適用されるETC料金と、その根拠（通常・深夜・休日のいずれか）"],
              ["breakdown", "道路ごとの距離と料金配分"],
              ["passed", "通過ICの一覧"],
              ["data_version", "料金データの版。改定時はこの値が変わります"],
            ]}
          />
          <p className="text-xs text-slate-500">
            ※レスポンス例は2026-12-19時点の実データ（通過ICは先頭2件のみ表示）。実際の値は区間・日時・料金改定で変わります。
            経由地がある場合は、区間ごとに分けて呼び出して合計してください。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <H2>IC検索 GET /v1/nodes</H2>
          <p>IC名の一部から候補を検索し、料金計算に使うnode_idを取得します。</p>
          <Table
            head={["パラメータ", "必須", "説明"]}
            rows={[["q", "必須", "検索文字列（IC名の一部。例：名古屋）"]]}
          />
          <Code>{`curl "https://api.kosoku-ryokin.com/v1/nodes?q=%E5%90%8D%E5%8F%A4%E5%B1%8B" \\
  -H "Authorization: Bearer kr_live_..."`}</Code>
          <p>
            レスポンスは候補の配列で、各要素にnode_id、名称、路線、事業者、種別（IC／スマートIC等）、
            緯度・経度（取得できる場合）を含みます。
          </p>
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
              ["429", "レート制限超過", "Retry-Afterヘッダーの秒数だけ待って再試行してください"],
              ["500", "サーバー側のエラー", "時間をおいて再試行してください。課金対象にはしません"],
            ]}
          />
        </section>

        <section className="flex flex-col gap-4">
          <H2>利用量・レート制限（案）</H2>
          <ul className="list-disc pl-5">
            <li>プランごとの月間リクエスト上限と分間レート制限は、<Link href="/developers/" className="font-bold text-primary hover:underline">料金プラン（案）</Link>をご覧ください。</li>
            <li>課金対象は、料金計算・IC検索へのリクエストのうち、正常応答（200）と区間なし（404）です。認証エラー・パラメータ不正・サーバーエラーは数えません。</li>
            <li>上限到達時は既定で停止（403）し、超過課金を有効化した場合のみ従量で継続します。</li>
            <li>レスポンスヘッダーで当月の利用量と上限を返す予定です。</li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <H2>JavaScript例</H2>
          <Code>{`const res = await fetch(
  "https://api.kosoku-ryokin.com/v1/fare?" +
    new URLSearchParams({
      from: "TOMEI-01",
      to: "TOMEI-30",
      class: "ordinary",
      departure: "2026-12-20T10:00:00+09:00",
    }),
  { headers: { Authorization: \`Bearer \${process.env.KOSOKU_API_KEY}\` } },
)
const data = await res.json()
console.log(data.applied.etc) // 適用ETC料金（円）`}</Code>
          <p>
            料金プランと提供開始時期については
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
