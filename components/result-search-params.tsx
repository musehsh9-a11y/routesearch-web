"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"

import {
  FareResult,
  localInputValue,
  type SelectedPlace,
} from "@/components/calculator"

const VEHICLE_VALUES = ["light", "ordinary", "medium", "large", "extra_large"]

function parsePlace(
  params: URLSearchParams,
  prefix: string,
): SelectedPlace | null {
  const id = params.get(`${prefix}Id`)
  const name = params.get(`${prefix}Name`)
  if (!id || !name) return null
  return {
    node: {
      node_id: id,
      name,
      route: "",
      route_name: params.get(`${prefix}Route`) ?? "",
      company: "",
      kind: params.get(`${prefix}Kind`) ?? "ic",
      lat: null,
      lon: null,
    },
    placeName: params.get(`${prefix}Place`) ?? undefined,
  }
}

function numericParam(
  params: URLSearchParams,
  key: string,
  fallback: string,
) {
  const value = params.get(key)
  return value && Number.isFinite(parseFloat(value)) && parseFloat(value) > 0
    ? value
    : fallback
}

export default function ResultSearchParams() {
  const params = useSearchParams()
  const from = parsePlace(params, "from")
  const via = parsePlace(params, "via")
  const to = parsePlace(params, "to")

  if (!from || !to) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-[20px] bg-white px-5 py-6 text-center shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <p className="text-[15px] font-bold text-slate-800">
            検索条件が見つかりませんでした
          </p>
          <p className="mt-1 text-sm text-slate-500">
            出発地と到着地を選んで、もう一度計算してください。
          </p>
        </div>
        <Link
          href="/"
          className="flex h-[52px] w-full items-center justify-center rounded-full bg-primary text-[17px] font-bold text-primary-foreground transition-colors hover:bg-primary/80"
        >
          入力に戻る
        </Link>
      </div>
    )
  }

  const vehicleParam = params.get("vehicle") ?? "ordinary"
  const vehicle = VEHICLE_VALUES.includes(vehicleParam)
    ? vehicleParam
    : "ordinary"
  const departureParam = params.get("departure") ?? ""
  const departure = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(departureParam)
    ? departureParam
    : localInputValue(new Date())

  return (
    <FareResult
      key={params.toString()}
      from={from}
      via={via}
      to={to}
      vehicle={vehicle}
      departure={departure}
      fuelEconomy={numericParam(params, "economy", "15.0")}
      fuelPrice={numericParam(params, "price", "170")}
      people={numericParam(params, "people", "1")}
    />
  )
}
