import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"

export const metadata: Metadata = {
  title: "特定商取引法に基づく表記",
  description:
    "高速料金APIの販売事業者、販売価格、支払方法、解約条件など、特定商取引法に基づく表記です。",
  alternates: { canonical: "/legal/tokushoho/" },
}

const ROWS: { label: string; body: React.ReactNode }[] = [
  {
    label: "販売業者",
    body: "平井悠貴",
  },
  {
    label: "運営責任者",
    body: "平井悠貴",
  },
  {
    label: "所在地",
    body: "請求があった場合には遅滞なく開示します。開示をご希望の場合は、下記の問い合わせ先メールアドレスまでご連絡ください。",
  },
  {
    label: "電話番号",
    body: "請求があった場合には遅滞なく開示します。開示をご希望の場合は、下記の問い合わせ先メールアドレスまでご連絡ください。",
  },
  {
    label: "問い合わせ先",
    body: (
      <>
        メールアドレス：
        <a
          href="mailto:support@kosoku-ryokin.com"
          className="font-bold text-primary hover:underline"
        >
          support@kosoku-ryokin.com
        </a>
      </>
    ),
  },
  {
    label: "販売価格",
    body: (
      <ul className="list-disc pl-5">
        <li>Freeプラン：無料（5,000回/月まで）</li>
        <li>Standardプラン：月額980円（税込、150,000回/月まで）</li>
        <li>
          Proプラン：月額4,980円（税込、1,000,000回/月まで）。超過課金を有効化した場合のみ、超過分について1回あたり0.01円（税込）が加算されます。超過課金の初期状態はオフで、有効化しない場合は上限到達時点で停止し、超過分は請求されません。
        </li>
        <li>
          FreeプランおよびStandardプランは月間上限に到達した時点で停止し、超過分が請求されることはありません。
        </li>
      </ul>
    ),
  },
  {
    label: "商品代金以外の必要料金",
    body: "インターネット接続にかかる通信料金等はお客様のご負担となります。当方への追加のお支払いはありません。",
  },
  {
    label: "支払方法",
    body: "クレジットカード決済（Stripe）",
  },
  {
    label: "支払時期",
    body: "有料プランは申込時に初回分が課金され、以降は毎月、申込日を基準日として自動更新・自動課金されます。Proプランで超過課金を有効化した場合、超過分は次回の請求に合算されます。",
  },
  {
    label: "サービス提供時期",
    body: "申込および決済の完了後、APIキーの発行をもって直ちにご利用いただけます。FreeプランはAPIキーの発行後、直ちにご利用いただけます。",
  },
  {
    label: "解約について",
    body: "有料プランはCustomer Portalからいつでも解約できます。解約後も、支払済みの当月分（契約期間の末日）まではご利用いただけます。日割り計算による返金は行いません。",
  },
  {
    label: "返品・返金について",
    body: "デジタルサービスの性質上、提供開始後の返品・返金はお受けできません。当方の責めに帰すべき事由によりサービスを提供できなかった場合は、個別にご相談ください。",
  },
  {
    label: "動作環境",
    body: "HTTPSでAPIへアクセスできる環境が必要です。APIの仕様はドキュメントをご確認ください。",
  },
]

export default function TokushohoPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} appStrip={false} />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-12 pt-5 text-sm leading-relaxed text-slate-700">
        <h1 className="border-l-4 border-primary pl-2.5 text-xl font-extrabold text-[#0f2a52]">
          特定商取引法に基づく表記
        </h1>
        <p>
          高速料金API（以下「本サービス」）の販売条件は次のとおりです。
          本サービスの利用条件の詳細は
          <Link href="/legal/terms/" className="font-bold text-primary hover:underline">
            利用規約
          </Link>
          をご確認ください。
        </p>
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left">
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label} className="border-b border-slate-200 last:border-b-0">
                  <th
                    scope="row"
                    className="w-32 bg-slate-50 px-4 py-3 align-top font-bold text-slate-900 sm:w-44"
                  >
                    {row.label}
                  </th>
                  <td className="px-4 py-3 align-top">{row.body}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          本サービスが返す料金は、各道路事業者が公表する料金データをもとに算出した推定値であり、
          実際の料金と異なる場合があります。正確な情報は各道路事業者の公式情報をご確認ください。
        </p>
        <p>
          <Link href="/developers/" className="font-bold text-primary hover:underline">
            高速料金APIのページへ戻る
          </Link>
          {" ／ "}
          <Link href="/legal/terms/" className="font-bold text-primary hover:underline">
            利用規約
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
