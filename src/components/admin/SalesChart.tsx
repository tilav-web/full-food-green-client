import React, { useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { LineChart, Table2 } from "lucide-react"
import { apiClient } from "@/api/axios"

type Granularity = "hour" | "day" | "week" | "month" | "year"
type Metric = "revenue" | "orders" | "profit" | "avgCheck" | "newCustomers"

interface Row {
  start: string
  label: string
  revenue: number
  orders: number
  profit: number
  avgCheck: number
  newCustomers: number
}

interface Timeseries {
  granularity: Granularity
  current: Row[]
  previous: Row[]
  totals: { current: Omit<Row, "start" | "label">; previous: Omit<Row, "start" | "label"> }
}

const GRANULARITIES: { id: Granularity; label: string; window: string; prevName: string }[] = [
  { id: "hour", label: "Soat", window: "Bugungi smena, soatlar bo'yicha", prevName: "Kecha" },
  { id: "day", label: "Kun", window: "Oxirgi 30 kun", prevName: "Oldingi 30 kun" },
  { id: "week", label: "Hafta", window: "Oxirgi 12 hafta", prevName: "Oldingi 12 hafta" },
  { id: "month", label: "Oy", window: "Oxirgi 12 oy", prevName: "O'tgan yil" },
  { id: "year", label: "Yil", window: "Oxirgi 5 yil", prevName: "Oldingi 5 yil" },
]

const METRICS: { id: Metric; label: string; money: boolean }[] = [
  { id: "revenue", label: "Tushum", money: true },
  { id: "orders", label: "Buyurtmalar", money: false },
  { id: "profit", label: "Sof foyda", money: true },
  { id: "avgCheck", label: "O'rtacha chek", money: true },
  { id: "newCustomers", label: "Yangi mijozlar", money: false },
]

const fmtFull = (v: number, money: boolean) => `${Math.round(v).toLocaleString("ru-RU")}${money ? " so'm" : " ta"}`

const fmtShort = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)} mln`
  if (a >= 1_000) return `${Math.round(v / 1_000)} ming`
  return String(Math.round(v))
}

/** Rounds the axis maximum up to a readable step and returns ~4 ticks */
const niceTicks = (min: number, max: number) => {
  const span = Math.max(max - min, 1)
  const raw = span / 4
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v)
  return { lo, hi: hi === lo ? lo + step : hi, ticks }
}

const H = 240
const PAD = { top: 16, right: 14, bottom: 30, left: 52 }

export const SalesChart: React.FC = () => {
  const [granularity, setGranularity] = useState<Granularity>("day")
  const [metric, setMetric] = useState<Metric>("revenue")
  const [showTable, setShowTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // Draw at the real pixel width so axis text stays readable on phones (no viewBox scaling)
  const [W, setW] = useState(720)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { data, isLoading, isError } = useQuery<Timeseries>({
    queryKey: ["salesTimeseries", granularity],
    queryFn: async () => (await apiClient.get("/reports/timeseries", { params: { granularity } })).data,
    staleTime: 60_000,
  })

  const g = GRANULARITIES.find((x) => x.id === granularity)!
  const m = METRICS.find((x) => x.id === metric)!

  const chart = useMemo(() => {
    if (!data) return null
    const cur = data.current.map((r) => r[metric])
    const prev = data.previous.map((r) => r[metric])
    const all = [...cur, ...prev]
    const { lo, hi, ticks } = niceTicks(Math.min(0, ...all), Math.max(0, ...all))
    const n = cur.length
    const innerW = W - PAD.left - PAD.right
    const innerH = H - PAD.top - PAD.bottom
    const x = (i: number) => PAD.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1))
    const y = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo)) * innerH
    const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
    // Enough x labels to read, never colliding: ~1 label per 80px, counted back from the latest bucket
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 80))))
    return { cur, prev, ticks, x, y, n, every, curPath: path(cur), prevPath: path(prev) }
  }, [data, metric, W])

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!chart || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    for (let i = 1; i < chart.n; i++) {
      if (Math.abs(chart.x(i) - px) < Math.abs(chart.x(best) - px)) best = i
    }
    setHover(best)
  }

  const totalCur = data?.totals.current[metric] ?? 0
  const totalPrev = data?.totals.previous[metric] ?? 0
  const change = totalPrev > 0 ? Math.round(((totalCur - totalPrev) / totalPrev) * 100) : null

  const pill = (active: boolean) =>
    `px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
      active
        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20"
        : "bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800"
    }`

  const hoverRow = hover !== null && data ? { cur: data.current[hover], prev: data.previous[hover] } : null
  const tooltipLeftPct = hover !== null && chart ? (chart.x(hover) / W) * 100 : 0

  return (
    <div className="rounded-3xl border border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 sm:p-5 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-100 dark:border-emerald-900">
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-tight">Sotuvlar dinamikasi</h3>
            <p className="text-[11px] text-neutral-400 font-medium">{g.window}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          {showTable ? <LineChart className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
          {showTable ? "Grafik" : "Jadval"}
        </button>
      </div>

      {/* Filters: one row each, granularity then metric */}
      <div className="space-y-2">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {GRANULARITIES.map((x) => (
            <button key={x.id} type="button" onClick={() => { setGranularity(x.id); setHover(null) }} className={pill(granularity === x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {METRICS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setMetric(x.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
                metric === x.id
                  ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  : "text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>

      {/* Headline total vs previous window */}
      {data && (
        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <span className="text-[10px] text-neutral-400 font-bold uppercase block">Jami ({g.window.toLowerCase()})</span>
            <span className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight">{fmtFull(totalCur, m.money)}</span>
          </div>
          {change !== null && (
            <span
              className={`mb-1 text-[11px] font-black px-2 py-0.5 rounded-lg ${
                change >= 0
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
              }`}
            >
              {change >= 0 ? "▲" : "▼"} {Math.abs(change)}% · {g.prevName.toLowerCase()}: {fmtFull(totalPrev, m.money)}
            </span>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-4 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
        <span className="flex items-center gap-1.5">
          <svg width="18" height="6" aria-hidden><line x1="0" y1="3" x2="18" y2="3" className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="2" /></svg>
          Joriy davr
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="18" height="6" aria-hidden><line x1="0" y1="3" x2="18" y2="3" className="stroke-neutral-400 dark:stroke-neutral-500" strokeWidth="2" strokeDasharray="4 3" /></svg>
          {g.prevName}
        </span>
      </div>

      {isLoading && <div className="h-[240px] rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />}
      {isError && <p className="text-xs text-red-600 font-semibold py-10 text-center">Grafik ma'lumotlarini yuklab bo'lmadi</p>}

      {/* Chart */}
      <div ref={boxRef} className={data && !showTable ? "relative" : "hidden"}>
      {data && chart && !showTable && (
        <>
          <svg
            ref={svgRef}
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            className="block touch-none select-none"
            role="img"
            aria-label={`${m.label}: ${g.window}`}
            onPointerMove={handleMove}
            onPointerDown={handleMove}
            onPointerLeave={() => setHover(null)}
          >
            {/* Grid + y axis */}
            {chart.ticks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={W - PAD.right}
                  y1={chart.y(t)}
                  y2={chart.y(t)}
                  className={t === 0 ? "stroke-neutral-300 dark:stroke-neutral-600" : "stroke-neutral-100 dark:stroke-neutral-800"}
                  strokeWidth="1"
                />
                <text x={PAD.left - 8} y={chart.y(t) + 3.5} textAnchor="end" className="fill-neutral-400 text-[10px] font-medium">
                  {fmtShort(t)}
                </text>
              </g>
            ))}

            {/* X labels */}
            {data.current.map((r, i) =>
              (chart.n - 1 - i) % chart.every === 0 ? (
                <text key={r.start} x={chart.x(i)} y={H - 10} textAnchor="middle" className="fill-neutral-400 text-[10px] font-medium">
                  {granularity === "week" ? r.label.split("–")[0] : r.label}
                </text>
              ) : null
            )}

            {/* Previous window (dashed, recessive) then current (solid) */}
            <path d={chart.prevPath} fill="none" className="stroke-neutral-400 dark:stroke-neutral-500" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
            <path d={chart.curPath} fill="none" className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

            {/* Crosshair + markers */}
            {hover !== null && (
              <g>
                <line x1={chart.x(hover)} x2={chart.x(hover)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-neutral-300 dark:stroke-neutral-600" strokeWidth="1" />
                <circle cx={chart.x(hover)} cy={chart.y(chart.prev[hover])} r="4" className="fill-neutral-400 stroke-white dark:stroke-neutral-900" strokeWidth="2" />
                <circle cx={chart.x(hover)} cy={chart.y(chart.cur[hover])} r="5" className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-neutral-900" strokeWidth="2" />
              </g>
            )}
          </svg>

          {/* Tooltip */}
          {hoverRow && (
            <div
              className="absolute top-0 pointer-events-none z-10 min-w-[170px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur px-3 py-2 shadow-lg"
              style={{
                left: `${tooltipLeftPct}%`,
                transform: `translateX(${tooltipLeftPct > 60 ? "calc(-100% - 12px)" : "12px"})`,
              }}
            >
              <p className="text-[11px] font-black text-neutral-900 dark:text-white mb-1">{hoverRow.cur.label}</p>
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" /> Joriy
                </span>
                <span className="font-black text-neutral-900 dark:text-white">{fmtFull(hoverRow.cur[metric], m.money)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                  <span className="h-2 w-2 rounded-full bg-neutral-400" /> {hoverRow.prev.label}
                </span>
                <span className="font-bold text-neutral-700 dark:text-neutral-300">{fmtFull(hoverRow.prev[metric], m.money)}</span>
              </div>
              {metric !== "orders" && (
                <p className="text-[10px] text-neutral-400 mt-1">{hoverRow.cur.orders} ta buyurtma</p>
              )}
            </div>
          )}
        </>
      )}
      </div>

      {/* Table view */}
      {data && showTable && (
        <div className="overflow-x-auto max-h-[360px] overflow-y-auto rounded-2xl border border-neutral-100 dark:border-neutral-800">
          <table className="w-full text-[11px]">
            <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400">
              <tr>
                <th className="text-left font-bold px-3 py-2">Davr</th>
                <th className="text-right font-bold px-3 py-2">Tushum</th>
                <th className="text-right font-bold px-3 py-2">Buyurtma</th>
                <th className="text-right font-bold px-3 py-2">Sof foyda</th>
                <th className="text-right font-bold px-3 py-2">O'rt. chek</th>
                <th className="text-right font-bold px-3 py-2">Yangi mijoz</th>
              </tr>
            </thead>
            <tbody>
              {[...data.current].reverse().map((r) => (
                <tr key={r.start} className="border-t border-neutral-100 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200">
                  <td className="px-3 py-1.5 font-bold whitespace-nowrap">{r.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.revenue.toLocaleString("ru-RU")}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.orders}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.profit.toLocaleString("ru-RU")}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.avgCheck.toLocaleString("ru-RU")}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.newCustomers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
