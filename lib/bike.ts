import coursesData from "@/data/bike-courses.json"
import areasData from "@/data/bike-areas.json"
import areaCoordsData from "@/data/bike-area-coords.json"
import holidayExcludedData from "@/data/bike-holiday-excluded.json"

// バイク高速割引プランナー（2026年版データ）
// - ツーリングプラン: data/bike-courses.json（公式発表別紙・各社約款別表）
// - 対象エリア内IC集合: data/bike-areas.json（scripts/gen-bike-areas.py で生成。
//   路線上のIC並び順で端点間を確定させる方式で、座標近似は使わない）
// - 料金: 既存API /api/fare を軽自動車等区分（vehicle=軽自動車）で呼ぶ

export type BikeCourse = {
  id: number
  region: string
  name: string
  days: number
  price: number
  until: string
  operator: string
  applyUrl: string
  segments: [string | null, string | null, string | null, string][]
}

export const COURSES = coursesData.courses as unknown as BikeCourse[]
export const DATA_CHECKED_AT = coursesData.checkedAt
const AREAS = areasData as unknown as Record<string, string[]>
const areaSets = new Map<number, Set<string>>(
  COURSES.map((c) => [c.id, new Set(AREAS[String(c.id)] ?? [])]),
)
// 料金APIの通過IC列は ic-nodes と別体系の node_id（SUPP-* 等）を返すことがあるため、
// 境界IC判定は座標でも引けるようにする（生成: scripts/gen-bike-areas.py）。
const AREA_COORDS = areaCoordsData as unknown as Record<
  string,
  [number, number, string][]
>
const coordKey = (lat: number, lon: number) =>
  `${lat.toFixed(5)},${lon.toFixed(5)}`
const areaCoordMaps = new Map<number, Map<string, string>>(
  COURSES.map((c) => [
    c.id,
    new Map(
      (AREA_COORDS[String(c.id)] ?? []).map(([lat, lon, nid]) => [
        coordKey(lat, lon),
        nid,
      ]),
    ),
  ]),
)

export const TOURING_FROM = "2026-04-01"
export const TEIRITSU_FROM = "2026-04-04"
export const TEIRITSU_UNTIL = "2026-11-29"

// 2026年の国民の祝日・振替休日・国民の休日
const HOLIDAYS_2026 = new Set([
  "2026-01-01", "2026-01-12", "2026-02-11", "2026-02-23", "2026-03-20",
  "2026-04-29", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06",
  "2026-07-20", "2026-08-11", "2026-09-21", "2026-09-22", "2026-09-23",
  "2026-10-12", "2026-11-03", "2026-11-23",
])

export function isWeekendOrHoliday(date: string): boolean {
  if (HOLIDAYS_2026.has(date)) return true
  const day = new Date(`${date}T12:00:00+09:00`).getDay()
  return day === 0 || day === 6
}

// 休日割引の適用除外日（2026年度38日、公式発表別紙カレンダー）。
// 料金エンジン側には除外日カレンダーを入れない方針のため、
// /bike/ ページ側だけで除外日の走行を通常料金に置き換える。
export const HOLIDAY_EXCLUDED_SOURCE_URL = holidayExcludedData.sourceUrl
const HOLIDAY_EXCLUDED_LABELS = new Map<string, string>(
  holidayExcludedData.periods.flatMap((p) =>
    p.dates.map((d) => [d, p.label] as [string, string]),
  ),
)

/** 適用除外日なら期間名（例: ゴールデンウイーク）、そうでなければ null */
export function holidayExcludedLabel(date: string): string | null {
  return HOLIDAY_EXCLUDED_LABELS.get(date) ?? null
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00+09:00`)
  d.setDate(d.getDate() + days)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function dateLabel(date: string): string {
  const d = new Date(`${date}T12:00:00+09:00`)
  const w = "日月火水木金土"[d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()}(${w})`
}

// 二輪車定率割引の対象外道路（公式発表）。都市高速も対象外。
const TEIRITSU_EXCLUDED_ROUTES = [
  "第三京浜道路", "横浜新道", "横浜横須賀道路", "第二阪奈道路",
  "第二神明道路", "第二神明道路北線", "八木山バイパス", "沖縄自動車道",
  "東京湾アクアライン",
]
const URBAN_ROUTE_RE =
  /^(首都高速|阪神高速|名古屋高速|福岡高速|北九州高速|広島高速|神戸淡路鳴門道|瀬戸大橋|瀬戸内しまなみ海道)|号線|環状線|湾岸線|上野線|楠線|横羽線|羽田線|三ツ沢線|東山線|淀川左岸線|目黒線|神戸山手線|新神戸トンネル|大高線|渋谷線|狩場線|神戸線|新宿線|東海線|万場線|大黒線|池袋線|三郷線|向島線|大和川線|川崎線|清須線|北神戸線|小松川線|横浜北線|深川線|小牧線|池田線|守口線|東大阪線|松原線|堺線|一宮線|大阪港線|台場線|晴海線|八重洲線|埼玉大宮線|埼玉新都心線|川口線/

export type FareLeg = {
  fromId: string
  fromName: string
  toId: string
  toName: string
  date: string
  distanceKm: number | null
  etc: number | null
  applied: number | null
  breakdown: { route_name: string; km: number | null; fare_share: number }[]
  passed: { node_id: string; name: string; lat?: number; lon?: number }[]
}

export type LegPlan = {
  leg: FareLeg
  /** 休日割引・通常（ETC時間帯割引適用後。適用除外日は割引なしの通常料金） */
  holidayFare: number | null
  /** 休日割引の適用除外日か（期間名。除外日でなければ null） */
  holidayExcludedLabel: string | null
  /** 定率割引を申し込んだ場合（対象外の走行は休日割引・通常のまま） */
  teiritsuFare: number | null
  teiritsuApplied: boolean
  teiritsuReason: string
}

const round10 = (v: number) => Math.round(v / 10) * 10

export function teiritsuEligibleDay(date: string): boolean {
  return date >= TEIRITSU_FROM && date <= TEIRITSU_UNTIL && isWeekendOrHoliday(date)
}

/** 1走行分の定率割引後料金。対象でなければ null。 */
export function teiritsuFareFor(leg: FareLeg): number | null {
  if (!teiritsuEligibleDay(leg.date)) return null
  if (leg.distanceKm == null || leg.distanceKm <= 80) return null
  if (leg.etc == null || leg.applied == null) return null
  // 対象外道路分は割引しない（内訳の料金按分で近似）
  let eligibleBase = leg.etc
  if (leg.breakdown.length > 0) {
    const totalShare = leg.breakdown.reduce((s, r) => s + r.fare_share, 0)
    if (totalShare > 0) {
      const eligibleShare = leg.breakdown
        .filter(
          (r) =>
            !TEIRITSU_EXCLUDED_ROUTES.includes(r.route_name) &&
            !URBAN_ROUTE_RE.test(r.route_name),
        )
        .reduce((s, r) => s + r.fare_share, 0)
      eligibleBase = (leg.etc * eligibleShare) / totalShare
    }
  }
  const rest = leg.etc - eligibleBase
  // 適用除外日は対象外道路分にも休日割引が付かないため通常料金のまま
  const restBase = holidayExcludedLabel(leg.date) ? leg.etc : leg.applied
  const restFare = leg.etc > 0 ? (rest * restBase) / leg.etc : rest
  // 割引後料金は四捨五入で10円単位（公式）
  return round10(eligibleBase * 0.625 + restFare)
}

export function planLeg(leg: FareLeg): LegPlan {
  const teiritsu = teiritsuFareFor(leg)
  const excludedLabel = holidayExcludedLabel(leg.date)
  // 適用除外日は料金APIの applied に休日割引が含まれていても使わず通常料金にする
  const applied = excludedLabel ? (leg.etc ?? leg.applied) : leg.applied
  let reason: string
  if (!teiritsuEligibleDay(leg.date)) {
    reason =
      leg.date < TEIRITSU_FROM || leg.date > TEIRITSU_UNTIL
        ? "実施期間外"
        : "平日のため対象外"
  } else if (leg.distanceKm == null) {
    reason = "距離不明のため判定不可"
  } else if (leg.distanceKm <= 80) {
    reason = `1走行${leg.distanceKm.toFixed(1)}kmで80km以下`
  } else if (teiritsu != null && applied != null && teiritsu >= applied) {
    reason = excludedLabel ? "通常料金の方が安い" : "休日割引の方が安い"
  } else {
    reason = `1走行${leg.distanceKm.toFixed(1)}kmで80km超`
  }
  return {
    leg,
    holidayFare: applied,
    holidayExcludedLabel: excludedLabel,
    teiritsuFare:
      teiritsu != null && applied != null ? Math.min(teiritsu, applied) : applied,
    teiritsuApplied: teiritsu != null && applied != null && teiritsu < applied,
    teiritsuReason: reason,
  }
}

export type TouringResult = {
  course: BikeCourse
  total: number
  /** エリア外区間の料金合計 */
  outsideFare: number
  outsideLegs: { label: string; fare: number; note: string }[]
  /** 入口・出口ともエリア外でプランが効かなかった走行数 */
  inapplicableLegs: number
  /** エリア内で乗り降りした走行数 */
  coveredLegs: number
  /** 境界ICで分割してエリア外分を概算した走行を含むか */
  hasBoundarySplit: boolean
}

/**
 * ツーリングプラン1コース分の計算結果。
 * result が null のときは候補から外れた理由を必ず返す（黙って消さない）。
 * silent は「エリア内走行がなく元々対象でない」通常の不適用で、表示対象外。
 */
export type TouringOutcome =
  | { result: TouringResult }
  | { result: null; reason: string; silent: boolean }

export type FareFetcher = (
  fromId: string,
  fromName: string,
  toId: string,
  toName: string,
  date: string,
) => Promise<FareLeg>

/**
 * ツーリングプラン1コース分の合計。
 * 公式ルール: 入口・出口のどちらかがエリア内ICでない走行はプラン不適用（全額別途）。
 * 片方だけエリア内の走行は境界で分割され、エリア外部分だけ別途料金
 * （エリア外部分が80km超なら定率割引も効く）。
 */
export async function touringTotal(
  course: BikeCourse,
  legs: LegPlan[],
  fetchFare: FareFetcher,
): Promise<TouringOutcome> {
  const area = areaSets.get(course.id)
  if (!area) {
    return { result: null, reason: "対象エリアのデータがありません", silent: false }
  }
  let outsideFare = 0
  let inapplicableLegs = 0
  let coveredLegs = 0
  let hasBoundarySplit = false
  const outsideLegs: TouringResult["outsideLegs"] = []

  for (const { leg, teiritsuFare, holidayExcludedLabel: legExcluded } of legs) {
    const fromIn = area.has(leg.fromId)
    const toIn = area.has(leg.toId)
    if (fromIn && toIn) {
      coveredLegs++
      continue
    }
    if (!fromIn && !toIn) {
      inapplicableLegs++
      if (teiritsuFare == null) {
        return {
          result: null,
          reason: `${leg.fromName}→${leg.toName}の料金を取得できませんでした`,
          silent: false,
        }
      }
      outsideFare += teiritsuFare
      outsideLegs.push({
        label: `${leg.fromName}→${leg.toName}`,
        fare: teiritsuFare,
        note:
          "入口・出口ともエリア外のためプラン不適用" +
          (legExcluded ? "（休日割引の適用除外日のため通常料金）" : ""),
      })
      continue
    }
    // 片方だけエリア内: 通過IC列から境界IC（エリア内側の最初のIC）を探す。
    // 通過IC列の node_id が別体系の場合は座標でエリア内ICに解決する。
    coveredLegs++
    const passed = leg.passed.length > 0
      ? leg.passed
      : [
          { node_id: leg.fromId, name: leg.fromName },
          { node_id: leg.toId, name: leg.toName },
        ]
    const coordMap = areaCoordMaps.get(course.id)
    const resolve = (p: (typeof passed)[number]) => {
      if (area.has(p.node_id)) return p
      if (p.lat != null && p.lon != null && coordMap) {
        const nid = coordMap.get(coordKey(p.lat, p.lon))
        if (nid) return { node_id: nid, name: p.name }
      }
      return null
    }
    let boundary: { node_id: string; name: string } | null = null
    if (fromIn && !toIn) {
      // 出口側から遡って最後のエリア内IC
      for (let i = passed.length - 1; i >= 0; i--) {
        boundary = resolve(passed[i])
        if (boundary) break
      }
    } else {
      for (const p of passed) {
        boundary = resolve(p)
        if (boundary) break
      }
    }
    if (!boundary || boundary.node_id === leg.fromId || boundary.node_id === leg.toId) {
      // 境界が取れない場合は全額をエリア外として保守的に計算
      if (teiritsuFare == null) {
        return {
          result: null,
          reason: `${leg.fromName}→${leg.toName}の料金を取得できませんでした`,
          silent: false,
        }
      }
      hasBoundarySplit = true
      outsideFare += teiritsuFare
      outsideLegs.push({
        label: `${leg.fromName}→${leg.toName}`,
        fare: teiritsuFare,
        note: "境界ICを特定できず全額をエリア外として計算",
      })
      continue
    }
    const subLabel = fromIn
      ? `${boundary.name}→${leg.toName}`
      : `${leg.fromName}→${boundary.name}`
    let sub: FareLeg
    try {
      sub = fromIn
        ? await fetchFare(boundary.node_id, boundary.name, leg.toId, leg.toName, leg.date)
        : await fetchFare(leg.fromId, leg.fromName, boundary.node_id, boundary.name, leg.date)
    } catch (e) {
      // 半ICの方向制限等で境界区間の料金が引けない（404等）場合は
      // コースを黙って消さず、理由付きで候補から外す
      const detail = (
        e instanceof Error ? e.message : "料金を取得できませんでした"
      ).replace("。ICを変更してお試しください。", "")
      return {
        result: null,
        reason: `境界区間 ${subLabel}：${detail}`,
        silent: false,
      }
    }
    const subPlan = planLeg(sub)
    const fare = subPlan.teiritsuFare
    if (fare == null) {
      return {
        result: null,
        reason: `境界区間 ${subLabel} の料金を取得できませんでした`,
        silent: false,
      }
    }
    hasBoundarySplit = true
    outsideFare += fare
    outsideLegs.push({
      label: subLabel,
      fare,
      note:
        (subPlan.teiritsuApplied
          ? `エリア外${sub.distanceKm?.toFixed(1) ?? "?"}kmに定率割引`
          : `エリア外${sub.distanceKm?.toFixed(1) ?? "?"}km分`) +
        (subPlan.holidayExcludedLabel && !subPlan.teiritsuApplied
          ? "（休日割引の適用除外日のため通常料金）"
          : ""),
    })
  }
  if (coveredLegs === 0) {
    return {
      result: null,
      reason: "入口・出口のどちらかがエリア内ICの走行がありません",
      silent: true,
    }
  }
  return {
    result: {
      course,
      total: course.price + outsideFare,
      outsideFare,
      outsideLegs,
      inapplicableLegs,
      coveredLegs,
      hasBoundarySplit,
    },
  }
}

export function courseAvailable(
  course: BikeCourse,
  startDate: string,
  tripDays: number,
): boolean {
  if (tripDays > course.days) return false
  if (startDate < TOURING_FROM) return false
  if (addDays(startDate, tripDays - 1) > course.until) return false
  return true
}
