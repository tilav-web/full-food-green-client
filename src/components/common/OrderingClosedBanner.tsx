import React from "react"
import { Clock, Store } from "lucide-react"
import { useOrderingStatus } from "@/hooks/useOrderingStatus"

/** Shown to customers while online ordering is closed */
export const OrderingClosedBanner: React.FC<{ className?: string }> = ({ className = "" }) => {
  const { data } = useOrderingStatus()
  if (!data || data.isOpen) return null

  return (
    <div
      className={`flex items-start gap-3 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 ${className}`}
    >
      <div className="h-9 w-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
        <Store className="h-4.5 w-4.5" />
      </div>
      <div className="space-y-0.5 min-w-0">
        <p className="text-xs font-black text-amber-900 dark:text-amber-200">{data.message}</p>
        {data.reason === "HOURS" && (
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
            <Clock className="h-3 w-3" /> Ish vaqti: {data.workStart} – {data.workEnd}
          </p>
        )}
      </div>
    </div>
  )
}
