import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import { Clock, Power, Store } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { apiClient } from "@/api/axios"
import { Button } from "@/components/ui/button"
import { useOrderingStatus, ORDERING_STATUS_KEY } from "@/hooks/useOrderingStatus"

const DEFAULT_MESSAGE = "Hozirda buyurtmalar qabul qilinmayapti. Tez orada qaytamiz!"

const useSaveOrderingSettings = () => {
  const queryClient = useQueryClient()
  return async (data: Record<string, string>) => {
    await apiClient.post("/settings", data)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ORDERING_STATUS_KEY }),
      queryClient.invalidateQueries({ queryKey: ["appSettings"] }),
    ])
  }
}

/** Manual switch state (orders_accepting), independent of working hours */
const useManualSwitch = () => {
  const { data: settings } = useQuery<Record<string, string>>({
    queryKey: ["appSettings"],
    queryFn: async () => (await apiClient.get("/settings")).data,
  })
  return settings ? settings.orders_accepting !== "false" : true
}

/** Compact pill for the admin header: shows the live status and toggles the manual switch */
export const OrderingQuickToggle: React.FC = () => {
  const { data: status } = useOrderingStatus()
  const manualOpen = useManualSwitch()
  const save = useSaveOrderingSettings()
  const [busy, setBusy] = useState(false)

  const isOpen = status?.isOpen ?? true

  const handleToggle = async () => {
    const next = !manualOpen
    const question = next
      ? "Buyurtma qabulini OCHISHni tasdiqlaysizmi?"
      : "Buyurtma qabulini YOPISHni tasdiqlaysizmi?\n\nMijozlar WebApp va bot orqali yangi buyurtma bera olmaydi. Kassa (zal) ishlashda davom etadi."
    if (!window.confirm(question)) return
    try {
      setBusy(true)
      await save({ orders_accepting: next ? "true" : "false" })
      toast.success(next ? "Buyurtma qabuli ochildi" : "Buyurtma qabuli yopildi")
    } catch {
      toast.error("Holatni o'zgartirib bo'lmadi")
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      title={isOpen ? "Bosib, buyurtma qabulini yopish" : "Bosib, buyurtma qabulini ochish"}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black border transition-all active:scale-95 disabled:opacity-60 ${
        isOpen
          ? "bg-emerald-600/25 text-emerald-300 border-emerald-500/40"
          : "bg-red-600/25 text-red-300 border-red-500/40"
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${isOpen ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`} />
      {isOpen ? "QABUL OCHIQ" : "QABUL YOPIQ"}
    </button>
  )
}

/** Full settings card: manual switch, closed message, automatic working hours */
export const OrderingSettingsCard: React.FC = () => {
  const { data: status } = useOrderingStatus()
  const manualOpen = useManualSwitch()
  const save = useSaveOrderingSettings()

  const [message, setMessage] = useState(DEFAULT_MESSAGE)
  const [hoursEnabled, setHoursEnabled] = useState(false)
  const [workStart, setWorkStart] = useState("09:00")
  const [workEnd, setWorkEnd] = useState("22:00")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!status) return
    setMessage(status.message || DEFAULT_MESSAGE)
    setHoursEnabled(status.workHoursEnabled)
    setWorkStart(status.workStart)
    setWorkEnd(status.workEnd)
  }, [status])

  const toggleManual = async () => {
    try {
      setBusy(true)
      await save({ orders_accepting: manualOpen ? "false" : "true" })
      toast.success(manualOpen ? "Buyurtma qabuli yopildi" : "Buyurtma qabuli ochildi")
    } catch {
      toast.error("Holatni o'zgartirib bo'lmadi")
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (hoursEnabled && (!workStart || !workEnd || workStart === workEnd)) {
      toast.error("Ish vaqtining boshlanish va tugash vaqtini to'g'ri kiriting")
      return
    }
    try {
      setBusy(true)
      await save({
        orders_closed_message: message.trim() || DEFAULT_MESSAGE,
        work_hours_enabled: hoursEnabled ? "true" : "false",
        work_start: workStart,
        work_end: workEnd,
      })
      toast.success("Buyurtma qabuli sozlamalari saqlandi")
    } catch {
      toast.error("Sozlamalarni saqlashda xatolik yuz berdi")
    } finally {
      setBusy(false)
    }
  }

  const isOpen = status?.isOpen ?? true
  const statusText = isOpen
    ? "Hozir buyurtmalar qabul qilinmoqda"
    : status?.reason === "HOURS"
      ? `Ish vaqtidan tashqari — avtomatik yopiq (${status.workStart} – ${status.workEnd})`
      : "Qo'lda yopilgan — mijozlar buyurtma bera olmaydi"

  return (
    <div className="rounded-3xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-3">
        <div
          className={`h-10 w-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
            isOpen
              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
              : "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400"
          }`}
        >
          <Store className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-black text-neutral-900 dark:text-white">Buyurtma Qabuli</h3>
          <p className="text-xs text-neutral-400">
            WebApp va bot orqali online buyurtmalarni vaqtincha to'xtatish. Kassa (zal) bunga bog'liq emas.
          </p>
        </div>
      </div>

      {/* Live status + manual switch */}
      <div
        className={`flex items-center justify-between gap-3 p-4 rounded-2xl border ${
          isOpen
            ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/60 dark:border-emerald-900/40"
            : "bg-red-50/60 dark:bg-red-950/20 border-red-200/60 dark:border-red-900/40"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${isOpen ? "bg-emerald-500 animate-pulse" : "bg-red-500"}`} />
          <p className={`text-xs font-bold ${isOpen ? "text-emerald-900 dark:text-emerald-200" : "text-red-900 dark:text-red-200"}`}>
            {statusText}
          </p>
        </div>
        <Button
          type="button"
          onClick={toggleManual}
          disabled={busy}
          className={`flex-shrink-0 rounded-xl text-xs font-bold px-4 py-2 gap-1.5 text-white ${
            manualOpen ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {manualOpen ? "Qabulni yopish" : "Qabulni ochish"}
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-3.5 max-w-lg">
        <div>
          <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300 block mb-1">
            Yopiq paytda mijozlarga ko'rsatiladigan xabar:
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={2}
            maxLength={200}
            className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
          />
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={hoursEnabled}
            onChange={(e) => setHoursEnabled(e.target.checked)}
            className="h-4 w-4 accent-emerald-600"
          />
          <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
            Ish vaqtidan tashqarida avtomatik yopilsin
          </span>
        </label>

        {hoursEnabled && (
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-neutral-400" />
            <input
              type="time"
              value={workStart}
              onChange={(e) => setWorkStart(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <span className="text-xs text-neutral-400">—</span>
            <input
              type="time"
              value={workEnd}
              onChange={(e) => setWorkEnd(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}

        <div className="pt-1">
          <Button
            type="submit"
            disabled={busy}
            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold px-5 py-2.5 shadow-md shadow-emerald-600/20 active:scale-98"
          >
            {busy ? "..." : "Sozlamalarni Saqlash"}
          </Button>
        </div>
      </form>
    </div>
  )
}
