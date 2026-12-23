import React from "react"
import { useQuery } from "@tanstack/react-query"
import { CalendarDays, Heart, Loader2, Megaphone, Phone, ShoppingBag, UtensilsCrossed, X } from "lucide-react"
import { apiClient } from "@/api/axios"

interface Insights {
  user: {
    id: string
    fullName?: string
    phone?: string
    username?: string
    telegramId?: string
    isBotActive?: boolean
    balance: number
    createdAt: string
  }
  stats: {
    totalSpent: number
    ordersCount: number
    cancelledCount: number
    avgCheck: number
    firstOrderAt: string | null
    lastOrderAt: string | null
    channels: { delivery: number; pickup: number; dineIn: number }
  }
  topItems: { name: string; quantity: number; spent: number; orders: number; lastAt: string }[]
  favorites?: { productId: string; name: string; price: number; likedAt: string }[]
  recentOrders: {
    id: string
    orderNumber: string
    createdAt: string
    totalAmount: number
    status: string
    type: string
    items: { name: string; quantity: number }[]
  }[]
}

const STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: "To'lov kutilmoqda",
  PAYMENT_REVIEW: "Chek tekshiruvda",
  PREPARING: "Tayyorlanmoqda",
  READY_FOR_DELIVERY: "Tayyor",
  DELIVERING: "Yetkazilmoqda",
  COMPLETED: "Bajarildi",
  CANCELLED: "Bekor qilingan",
}

const TYPE_LABEL: Record<string, string> = {
  ONLINE_DELIVERY: "Yetkazib berish",
  ONLINE_PICKUP: "Olib ketish",
  DINE_IN: "Zal",
}

export const formatDate = (iso?: string | null, withTime = false) => {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  })
}

/** "3 kun oldin" style relative time */
export const timeAgo = (iso?: string | null) => {
  if (!iso) return ""
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return "bugun"
  if (days === 1) return "kecha"
  if (days < 30) return `${days} kun oldin`
  if (days < 365) return `${Math.floor(days / 30)} oy oldin`
  return `${Math.floor(days / 365)} yil oldin`
}

const money = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} so'm`

export const CustomerInsightsModal: React.FC<{
  userId: string | null
  onClose: () => void
  onSendOffer: (user: { id: string; fullName?: string }) => void
}> = ({ userId, onClose, onSendOffer }) => {
  const { data, isLoading, isError } = useQuery<Insights>({
    queryKey: ["customerInsights", userId],
    queryFn: async () => (await apiClient.get(`/users/${userId}/insights`)).data,
    enabled: !!userId,
  })

  if (!userId) return null
  const u = data?.user
  const s = data?.stats
  const maxQty = Math.max(1, ...(data?.topItems || []).map((i) => i.quantity))

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-neutral-100 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black flex-shrink-0">
              {(u?.fullName || "M")[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-neutral-900 dark:text-white truncate">{u?.fullName || "Mijoz"}</h3>
              <div className="flex items-center gap-2 text-[11px] text-neutral-500 flex-wrap">
                {u?.phone && (
                  <a href={`tel:${u.phone}`} className="flex items-center gap-1 font-semibold text-neutral-700 dark:text-neutral-300 hover:text-emerald-600">
                    <Phone className="h-3 w-3" /> {u.phone}
                  </a>
                )}
                {u?.username && <span>@{u.username}</span>}
                {u && (
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" /> Ro'yxatdan o'tgan: {formatDate(u.createdAt, true)}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500" aria-label="Yopish">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {isLoading && (
            <div className="py-16 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
            </div>
          )}
          {isError && <p className="py-10 text-center text-xs font-semibold text-red-600">Ma'lumotlarni yuklab bo'lmadi</p>}

          {data && s && (
            <>
              {/* Totals */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: "Jami xarid", value: money(s.totalSpent), accent: true },
                  { label: "Buyurtmalar", value: `${s.ordersCount} ta` },
                  { label: "O'rtacha chek", value: money(s.avgCheck) },
                  { label: "Oxirgi xarid", value: s.lastOrderAt ? timeAgo(s.lastOrderAt) : "Hali yo'q" },
                ].map((c) => (
                  <div key={c.label} className="p-3 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-800/40">
                    <span className="text-[10px] font-bold text-neutral-400 uppercase block">{c.label}</span>
                    <span className={`text-sm font-black ${c.accent ? "text-emerald-700 dark:text-emerald-400" : "text-neutral-900 dark:text-white"}`}>{c.value}</span>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-neutral-500 leading-relaxed">
                Birinchi xarid: <b>{formatDate(s.firstOrderAt)}</b> · Oxirgi: <b>{formatDate(s.lastOrderAt, true)}</b> · Yetkazib berish:{" "}
                <b>{s.channels.delivery}</b>, olib ketish: <b>{s.channels.pickup}</b>, zal: <b>{s.channels.dineIn}</b>
                {s.cancelledCount > 0 && <> · Bekor qilingan: <b>{s.cancelledCount}</b></>} · Balans: <b>{money(u!.balance)}</b>
              </p>

              {/* Favourite dishes */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <UtensilsCrossed className="h-3.5 w-3.5 text-emerald-600" /> Eng ko'p olgan taomlari
                </h4>
                {data.topItems.length === 0 ? (
                  <p className="text-[11px] text-neutral-400">Hali xarid qilmagan</p>
                ) : (
                  <div className="space-y-1.5">
                    {data.topItems.map((it) => (
                      <div key={it.name} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">{it.name}</span>
                          <span className="text-neutral-500 whitespace-nowrap">
                            <b className="text-neutral-900 dark:text-white">{it.quantity} ta</b> · {money(it.spent)} · {timeAgo(it.lastAt)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(it.quantity / maxQty) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ❤️ dishes the customer liked in the app */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" /> Sevimli taomlari ({data.favorites?.length || 0})
                </h4>
                {!data.favorites?.length ? (
                  <p className="text-[11px] text-neutral-400">Hali hech bir taomga ❤️ bosmagan</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.favorites.map((f) => (
                      <span
                        key={f.productId}
                        title={`❤️ ${formatDate(f.likedAt, true)}`}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200/70 dark:border-rose-900/50"
                      >
                        {f.name} · {money(f.price)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent orders */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-emerald-600" /> Oxirgi buyurtmalari
                </h4>
                {data.recentOrders.length === 0 ? (
                  <p className="text-[11px] text-neutral-400">Buyurtmalar yo'q</p>
                ) : (
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-2xl border border-neutral-100 dark:border-neutral-800">
                    {data.recentOrders.map((o) => (
                      <div key={o.id} className="p-2.5 text-[11px] flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-neutral-900 dark:text-white">#{o.orderNumber}</span>
                            <span className="text-neutral-400">{formatDate(o.createdAt, true)}</span>
                            <span className="text-neutral-400">· {TYPE_LABEL[o.type] || o.type}</span>
                          </div>
                          <p className="text-neutral-500 truncate">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className={`font-black block ${o.status === "CANCELLED" ? "text-neutral-400 line-through" : "text-neutral-900 dark:text-white"}`}>
                            {money(o.totalAmount)}
                          </span>
                          <span className="text-[10px] text-neutral-400">{STATUS_LABEL[o.status] || o.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer action */}
        {u && (
          <div className="sticky bottom-0 p-4 border-t border-neutral-100 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 backdrop-blur">
            <button
              type="button"
              disabled={!u.telegramId || u.isBotActive === false}
              onClick={() => onSendOffer({ id: u.id, fullName: u.fullName })}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-neutral-300 dark:disabled:bg-neutral-800 text-white text-xs font-black shadow-md shadow-emerald-600/20"
            >
              <Megaphone className="h-4 w-4" />
              {!u.telegramId ? "Bot ulanmagan — xabar yuborib bo'lmaydi" : u.isBotActive === false ? "Botni bloklagan" : "Shu mijozga taklif yuborish"}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
