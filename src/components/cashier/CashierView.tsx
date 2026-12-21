import React, { useEffect, useMemo } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Skeleton } from "@/components/ui/skeleton"
import { apiClient } from "@/api/axios"
import {
  Receipt,
  Car,
  Package,
  Eye,
  X,
  Plus,
  Minus,
  Volume2,
  VolumeX,
  Search,
  ExternalLink,
  FileText,
  Check,
  LayoutGrid,
  ShoppingBag,
  Flame,
  GripVertical,
  Wallet,
  UserCheck,
  Loader2,
  Trash2,
  Printer,
  Ban,
  Layers,
  ChevronDown,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useTranslation } from "@/i18n/useTranslation"
import { useTelegram } from "@/hooks/useTelegram"
import { ProductSearchSelect } from "@/components/common/ProductSearchSelect"
import { getImageUrl } from "@/lib/utils"
import { SoliqReceiptModal } from "./SoliqReceiptModal"
import { PrinterSettingsModal } from "./PrinterSettingsModal"
import {
  getPrinterSettings,
  savePrinterSettings,
  quickPrintOrder,
  checkPrinterStatus,
  type PrinterSettings,
  type PrinterStatusInfo,
} from "@/lib/thermalPrintService"
import type { Order, Product, Category, OrderStatus, User } from "@/types"

import { socket, joinStaffRoom } from "@/api/socket"

const NOTIFICATION_SOUND = "/mixkit-happy-bells-notification-937.wav"
let sharedAudio: HTMLAudioElement | null = null
let audioUnlocked = false

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio(NOTIFICATION_SOUND)
    sharedAudio.preload = "auto"
  }
  return sharedAudio
}

function unlockSharedAudio(): Promise<void> {
  const a = getSharedAudio()
  if (audioUnlocked) return Promise.resolve()
  const prev = a.volume
  a.volume = 0.01
  return a
    .play()
    .then(() => {
      a.pause()
      a.currentTime = 0
      a.volume = prev
      audioUnlocked = true
    })
    .catch((err) => {
      a.volume = prev
      throw err
    })
}

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string; border: string }> = {
  PENDING_PAYMENT: {
    label: "To'lov kutilmoqda",
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
  },
  PAYMENT_REVIEW: {
    label: "Chek tekshirilmoqda",
    bg: "bg-sky-50 dark:bg-sky-950/40",
    text: "text-sky-700 dark:text-sky-300",
    border: "border-sky-200 dark:border-sky-800",
  },
  PREPARING: {
    label: "Oshxonada tayyorlanmoqda",
    bg: "bg-yellow-50 dark:bg-yellow-950/40",
    text: "text-yellow-700 dark:text-yellow-300",
    border: "border-yellow-200 dark:border-yellow-800",
  },
  READY_FOR_DELIVERY: {
    label: "Yetkazishga tayyor",
    bg: "bg-purple-50 dark:bg-purple-950/40",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-800",
  },
  DELIVERING: {
    label: "Yetkazilmoqda (Kuryerda)",
    bg: "bg-indigo-50 dark:bg-indigo-950/40",
    text: "text-indigo-700 dark:text-indigo-300",
    border: "border-indigo-200 dark:border-indigo-800",
  },
  COMPLETED: {
    label: "Yetkazildi (Yakunlangan)",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800",
  },
  CANCELLED: {
    label: "Bekor qilingan",
    bg: "bg-red-50 dark:bg-red-950/40",
    text: "text-red-700 dark:text-red-300",
    border: "border-red-200 dark:border-red-800",
  },
}

export const getCategoryIconSrc = (c: { id?: string; name?: string; slug?: string; imageUrl?: string }) => {
  if (c.imageUrl && c.imageUrl.trim() !== "") {
    return getImageUrl(c.imageUrl)
  }
  const slug = c.slug?.toLowerCase() || ""
  const name = c.name?.toLowerCase() || ""
  if (slug.includes("asosiy") || name.includes("asosiy")) return "/categories/cat_asosiy.jpg"
  if (slug.includes("garnir") || name.includes("garnir")) return "/categories/cat_garnirlar.jpg"
  if (slug.includes("desert") || name.includes("desert")) return "/categories/cat_desertlar.jpg"
  if (slug.includes("salat") || name.includes("salat")) return "/categories/cat_salatlar.jpg"
  if (slug.includes("combo") || slug.includes("set") || name.includes("combo") || name.includes("set")) return "/categories/cat_combo.jpg"
  if (slug.includes("ichimlik") || name.includes("ichimlik")) return "/categories/cat_ichimliklar.jpg"
  if (slug.includes("non") || name.includes("non")) return "/categories/cat_nonlar.jpg"
  return getImageUrl(c.imageUrl)
}

const renderStatusBadge = (status: string) => {
  const conf = STATUS_CONFIG[status] || {
    label: status,
    bg: "bg-neutral-100 dark:bg-neutral-800",
    text: "text-neutral-700 dark:text-neutral-300",
    border: "border-neutral-200 dark:border-neutral-700",
  }

  return (
    <div
      className={`w-full text-center py-2 px-3 rounded-2xl border text-xs font-bold ${conf.bg} ${conf.text} ${conf.border}`}
    >
      {conf.label}
    </div>
  )
}

export const CashierView: React.FC = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const { triggerHaptic } = useTelegram()

  const [soundBlocked, setSoundBlocked] = React.useState(!audioUnlocked)
  const [audioReady, setAudioReady] = React.useState(audioUnlocked)

  // URL State
  const activeTab = (searchParams.get("tab") as "ORDERS" | "POS" | "KIRIM" | "STOPLIST") || "ORDERS"
  const orderFilter = searchParams.get("status") || "ALL"
  const activeReceiptId = searchParams.get("receipt") || null
  const activeYandexId = searchParams.get("yandex") || null
  const [soliqPrintingOrder, setSoliqPrintingOrder] = React.useState<Order | null>(null)
  const [printerSettingsOpen, setPrinterSettingsOpen] = React.useState(false)
  const [printerSettings, setPrinterSettings] = React.useState<PrinterSettings>(getPrinterSettings())
  const [printerStatus, setPrinterStatus] = React.useState<PrinterStatusInfo>({
    online: false,
    connected: false,
    printerName: "Xprinter XP-Q890K",
    source: "fallback",
    statusText: "Tekshirilmoqda...",
  })

  const refreshPrinterStatus = React.useCallback(async () => {
    try {
      const st = await checkPrinterStatus()
      setPrinterStatus(st)
    } catch {
      // ignore
    }
  }, [])

  React.useEffect(() => {
    refreshPrinterStatus()
    const timer = setInterval(refreshPrinterStatus, 7000)
    return () => clearInterval(timer)
  }, [refreshPrinterStatus])

  // 1-Click Direct Print to Xprinter with automatic fallback to SoliqReceiptModal
  const handlePrintOrder = async (order: Order, forcePreview: boolean = false, options?: { openDrawer?: boolean }) => {
    triggerHaptic("light")
    if (!order) return

    // If forcePreview or quickPrint is disabled, open SoliqReceiptModal preview
    if (forcePreview || !printerSettings.quickPrintEnabled) {
      setSoliqPrintingOrder(order)
      return
    }

    try {
      toast.info(`Chek #${order.orderNumber} Xprinterga yuborilmoqda...`, { duration: 1500 })
      const ok = await quickPrintOrder(order, printerSettings, options)
      if (ok) {
        toast.success(`Xprinter: #${order.orderNumber} cheki chop etishga yuborildi!`)
      } else {
        console.warn("Direct print failed, falling back to modal preview")
        setSoliqPrintingOrder(order)
      }
    } catch (err) {
      console.error("Direct print exception, falling back to modal:", err)
      setSoliqPrintingOrder(order)
    }
  }

  const setActiveTab = (tab: "ORDERS" | "POS" | "KIRIM" | "STOPLIST") => {
    const next = new URLSearchParams(searchParams)
    next.set("tab", tab)
    setSearchParams(next)
  }

  const setOrderFilter = (status: string) => {
    const next = new URLSearchParams(searchParams)
    if (status === "ALL") {
      next.delete("status")
    } else {
      next.set("status", status)
    }
    setSearchParams(next)
  }

  // Audio gesture unlocker
  useEffect(() => {
    const onGesture = () => {
      unlockSharedAudio()
        .then(() => {
          setSoundBlocked(false)
          setAudioReady(true)
          window.removeEventListener("click", onGesture)
          window.removeEventListener("keydown", onGesture)
          window.removeEventListener("touchstart", onGesture)
        })
        .catch(() => {})
    }

    if (!audioUnlocked) {
      window.addEventListener("click", onGesture)
      window.addEventListener("keydown", onGesture)
      window.addEventListener("touchstart", onGesture)
    }

    return () => {
      window.removeEventListener("click", onGesture)
      window.removeEventListener("keydown", onGesture)
      window.removeEventListener("touchstart", onGesture)
    }
  }, [])

  const enableSound = () => {
    const a = getSharedAudio()
    a.volume = 1
    a.currentTime = 0
    a.play()
      .then(() => {
        audioUnlocked = true
        setSoundBlocked(false)
        setAudioReady(true)
        triggerHaptic("success")
      })
      .catch((err) => {
        console.warn("[CashierAudio] Play failed:", err)
      })
  }

  const playNotificationChime = () => {
    try {
      const a = getSharedAudio()
      a.pause()
      a.currentTime = 0
      a.volume = 1
      a.play()
        .then(() => {
          setSoundBlocked(false)
          setAudioReady(true)
        })
        .catch((err) => {
          console.warn("[CashierAudio] Audio blocked by browser:", err)
          setSoundBlocked(true)
          // Fallback Web Audio oscillator chime
          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)()
            const osc = audioCtx.createOscillator()
            const gain = audioCtx.createGain()
            osc.type = "sine"
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime)
            osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15)
            gain.gain.setValueAtTime(0.3, audioCtx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6)
            osc.connect(gain)
            gain.connect(audioCtx.destination)
            osc.start()
            osc.stop(audioCtx.currentTime + 0.6)
          } catch (e) {}
        })
    } catch (e) {
      setSoundBlocked(true)
    }
  }

  // 1. Orders data (Instant WebSocket events + fallback background sync)
  const { data: orders = [] } = useQuery<Order[]>({
    queryKey: ["cashierOrders"],
    queryFn: async () => (await apiClient.get("/orders")).data,
    refetchInterval: 15000,
  })

  // 2. Real-Time WebSocket Connection & Instant Audio Alert & Auto-Printing for Online Orders
  useEffect(() => {
    const leaveRoom = joinStaffRoom("join_cashier")

    const handleNewOrder = (order: Order) => {
      if (order?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) => {
          const exists = old.some((o) => o.id === order.id)
          return exists ? old.map((o) => (o.id === order.id ? { ...o, ...order } : o)) : [order, ...old]
        })
      }
      queryClient.invalidateQueries({ queryKey: ["cashierOrders"] })
      // Kassir o'zi zal uchun yaratgan buyurtmalar uchun tovush bu yerda emas (POS checkout'da)
      if (order?.type === "DINE_IN") {
        return
      }
      triggerHaptic("heavy")
      playNotificationChime()
    }

    const handleOrderUpdated = (order: Order) => {
      if (order?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
          old.map((o) => (o.id === order.id ? { ...o, ...order, items: order.items || o.items } : o))
        )
      }
      // If payment review receipt uploaded, chime
      if (order?.status === "PAYMENT_REVIEW") {
        triggerHaptic("heavy")
        playNotificationChime()
      }
    }

    const handleUserBalanceUpdated = (payload: { userId: string; balance: number }) => {
      queryClient.invalidateQueries({ queryKey: ["posCustomerSearch"] })
      setPosSelectedCustomer((prev) =>
        prev && prev.id === payload?.userId ? { ...prev, balance: payload.balance } : prev
      )
    }

    socket.on("new_order", handleNewOrder)
    socket.on("order_updated", handleOrderUpdated)
    socket.on("user_balance_updated", handleUserBalanceUpdated)

    return () => {
      leaveRoom()
      socket.off("new_order", handleNewOrder)
      socket.off("order_updated", handleOrderUpdated)
      socket.off("user_balance_updated", handleUserBalanceUpdated)
    }
  }, [queryClient, triggerHaptic, printerSettings])

  // 3. Products & Categories data
  const { data: products = [], isLoading: isProductsLoading, refetch: refetchProducts } = useQuery<Product[]>({
    queryKey: ["cashierProducts"],
    queryFn: async () => (await apiClient.get("/products")).data,
  })

  const { data: categories = [], isLoading: isCategoriesLoading } = useQuery<Category[]>({
    queryKey: ["cashierCategories"],
    queryFn: async () => (await apiClient.get("/products/categories")).data,
  })

  const { data: dbSettings } = useQuery<Record<string, string>>({
    queryKey: ["appSettings"],
    queryFn: async () => (await apiClient.get("/settings")).data,
  })

  useEffect(() => {
    if (dbSettings) {
      const phone = dbSettings.restaurant_phone || dbSettings.support_phone || "+998 33 888 60 60"
      const name = dbSettings.restaurant_name || "FULL FOOD"
      savePrinterSettings({
        restaurantName: name,
        restaurantPhone: phone,
      })
      setPrinterSettings((prev) => ({
        ...prev,
        restaurantName: name,
        restaurantPhone: phone,
      }))
    }
  }, [dbSettings])

  // Helper to find image for dish
  const getDishImage = (productId?: string) => {
    if (!productId) return "/logo.jpg"
    const found = products.find((p) => p.id === productId)
    return getImageUrl(found?.imageUrl)
  }

  // Modals state derived from URL
  const selectedReceiptOrder = useMemo(
    () => orders.find((o) => o.id === activeReceiptId) || null,
    [orders, activeReceiptId]
  )

  const yandexConfirmOrder = useMemo(
    () => orders.find((o) => o.id === activeYandexId) || null,
    [orders, activeYandexId]
  )

  const [isDispatchingYandex, setIsDispatchingYandex] = React.useState(false)

  // Stop-List & Availability State
  const [stopListSearch, setStopListSearch] = React.useState("")
  const [stopListCategory, setStopListCategory] = React.useState("ALL")
  const [stopListStatusFilter, setStopListStatusFilter] = React.useState<"ALL" | "INACTIVE" | "ACTIVE">("ALL")
  const [togglingProductId, setTogglingProductId] = React.useState<string | null>(null)

  const inactiveProducts = useMemo(() => products.filter((p) => p.isActive === false), [products])
  const inactiveProductsCount = inactiveProducts.length

  const filteredStopListProducts = useMemo(() => {
    return products.filter((p) => {
      const q = stopListSearch.toLowerCase().trim()
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category?.name && p.category.name.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q))

      const matchesCat =
        stopListCategory === "ALL" ||
        p.categoryId === stopListCategory ||
        p.category?.id === stopListCategory

      const matchesStatus =
        stopListStatusFilter === "ALL" ||
        (stopListStatusFilter === "INACTIVE" && p.isActive === false) ||
        (stopListStatusFilter === "ACTIVE" && p.isActive !== false)

      return matchesSearch && matchesCat && matchesStatus
    })
  }, [products, stopListSearch, stopListCategory, stopListStatusFilter])

  const handleToggleProductActive = async (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    const target = products.find((p) => p.id === productId)
    if (!target) return
    const newActiveState = target.isActive === false

    try {
      setTogglingProductId(productId)
      triggerHaptic("medium")

      // Optimistic cache update
      queryClient.setQueryData<Product[]>(["cashierProducts"], (old) => {
        if (!old) return []
        return old.map((p) => (p.id === productId ? { ...p, isActive: newActiveState } : p))
      })
      queryClient.setQueryData<Product[]>(["products"], (old) => {
        if (!old) return []
        return old.map((p) => (p.id === productId ? { ...p, isActive: newActiveState } : p))
      })

      await apiClient.patch(`/products/${productId}/toggle-active`)

      await queryClient.invalidateQueries({ queryKey: ["cashierProducts"] })
      await queryClient.invalidateQueries({ queryKey: ["products"] })
      await queryClient.invalidateQueries({ queryKey: ["adminProducts"] })

      if (newActiveState) {
        toast.success(`"${target.name}" yana menyuga qo'shildi (Faol)`)
      } else {
        toast.warning(`"${target.name}" stop-listga kiritildi (Nofaol)`)
      }
    } catch (err) {
      console.error(err)
      toast.error("Holatni o'zgartirishda xatolik yuz berdi")
      refetchProducts()
    } finally {
      setTogglingProductId(null)
    }
  }

interface PosDraftOrder {
  id: string
  orderNumber: number
  cart: Array<{ product: Product; quantity: number }>
  customerName: string
  selectedCustomer: User | null
  paymentMethod: "CASH" | "TERMINAL" | "BALANCE"
}

  // POS Multi-Draft Orders State (Parallel orders without finishing previous one)
  const [draftOrders, setDraftOrders] = React.useState<PosDraftOrder[]>(() => {
    try {
      const saved = localStorage.getItem("fullfood_pos_draft_orders_v2")
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch (_) {}
    return [
      {
        id: "draft-1",
        orderNumber: 1,
        cart: [],
        customerName: "Zal Mijoz",
        selectedCustomer: null,
        paymentMethod: "CASH",
      },
    ]
  })

  const [activeDraftId, setActiveDraftId] = React.useState<string>(() => {
    try {
      const savedId = localStorage.getItem("fullfood_pos_active_draft_id")
      if (savedId) return savedId
    } catch (_) {}
    return "draft-1"
  })

  // Find initial active draft
  const initialActiveDraft = draftOrders.find((d) => d.id === activeDraftId) || draftOrders[0]

  // POS State (Walk-in customer order - bound to active draft)
  const [posCart, setPosCart] = React.useState<Array<{ product: Product; quantity: number }>>(
    initialActiveDraft ? initialActiveDraft.cart : []
  )
  const [posCustomerName, setPosCustomerName] = React.useState(
    initialActiveDraft ? initialActiveDraft.customerName : "Zal Mijoz"
  )
  const [isCustomerInputOpen, setIsCustomerInputOpen] = React.useState(false)
  const [posPaymentMethod, setPosPaymentMethod] = React.useState<"CASH" | "TERMINAL" | "BALANCE">(
    initialActiveDraft ? initialActiveDraft.paymentMethod : "CASH"
  )
  const [posSelectedCategory, setPosSelectedCategory] = React.useState<string>("")
  const [posSearchQuery, setPosSearchQuery] = React.useState<string>("")
  const [posSortBy, setPosSortBy] = React.useState<"SALES" | "NAME" | "PRICE_ASC" | "PRICE_DESC">("SALES")
  const [posSelectedCustomer, setPosSelectedCustomer] = React.useState<User | null>(
    initialActiveDraft ? initialActiveDraft.selectedCustomer : null
  )
  const [customerSearchQuery, setCustomerSearchQuery] = React.useState("")
  const [customerSearchResults, setCustomerSearchResults] = React.useState<User[]>([])
  const [isSearchingCustomer, setIsSearchingCustomer] = React.useState(false)

  // Synchronize current active order's cart/customer/payment with draftOrders & localStorage
  React.useEffect(() => {
    setDraftOrders((prev) => {
      const updated = prev.map((o) =>
        o.id === activeDraftId
          ? {
              ...o,
              cart: posCart,
              customerName: posCustomerName,
              selectedCustomer: posSelectedCustomer,
              paymentMethod: posPaymentMethod,
            }
          : o
      )
      try {
        localStorage.setItem("fullfood_pos_draft_orders_v2", JSON.stringify(updated))
        localStorage.setItem("fullfood_pos_active_draft_id", activeDraftId)
      } catch (_) {}
      return updated
    })
  }, [posCart, posCustomerName, posSelectedCustomer, posPaymentMethod, activeDraftId])

  // Switch to another draft order
  const switchToDraftOrder = (targetId: string) => {
    if (targetId === activeDraftId) return
    const target = draftOrders.find((o) => o.id === targetId)
    if (!target) return

    // Immediately save current active state
    setDraftOrders((prev) =>
      prev.map((o) =>
        o.id === activeDraftId
          ? {
              ...o,
              cart: posCart,
              customerName: posCustomerName,
              selectedCustomer: posSelectedCustomer,
              paymentMethod: posPaymentMethod,
            }
          : o
      )
    )

    setActiveDraftId(targetId)
    setPosCart(target.cart || [])
    setPosCustomerName(target.customerName || "Zal Mijoz")
    setPosSelectedCustomer(target.selectedCustomer || null)
    setPosPaymentMethod(target.paymentMethod || "CASH")
    setIsCustomerInputOpen(false)
    setCustomerSearchQuery("")
    setCustomerSearchResults([])
    triggerHaptic("light")
  }

  // Add a new draft order (parallel customer order)
  const addNewDraftOrder = () => {
    const existingNumbers = new Set(draftOrders.map((o) => o.orderNumber))
    let nextNum = 1
    while (existingNumbers.has(nextNum)) {
      nextNum++
    }

    const newDraftId = `draft-${Date.now()}`
    const newOrder: PosDraftOrder = {
      id: newDraftId,
      orderNumber: nextNum,
      cart: [],
      customerName: "Zal Mijoz",
      selectedCustomer: null,
      paymentMethod: "CASH",
    }

    const updated = draftOrders.map((o) =>
      o.id === activeDraftId
        ? {
            ...o,
            cart: posCart,
            customerName: posCustomerName,
            selectedCustomer: posSelectedCustomer,
            paymentMethod: posPaymentMethod,
          }
        : o
    )

    const finalDrafts = [...updated, newOrder]
    setDraftOrders(finalDrafts)
    setActiveDraftId(newDraftId)
    setPosCart([])
    setPosCustomerName("Zal Mijoz")
    setPosSelectedCustomer(null)
    setPosPaymentMethod("CASH")
    setIsCustomerInputOpen(false)
    setCustomerSearchQuery("")
    setCustomerSearchResults([])

    try {
      localStorage.setItem("fullfood_pos_draft_orders_v2", JSON.stringify(finalDrafts))
      localStorage.setItem("fullfood_pos_active_draft_id", newDraftId)
    } catch (_) {}

    toast.info(`${nextNum}-buyurtma ochildi`)
    triggerHaptic("medium")
  }

  // Close or remove a draft order
  const closeDraftOrder = (orderIdToClose: string) => {
    if (draftOrders.length <= 1) {
      setPosCart([])
      setPosCustomerName("Zal Mijoz")
      setPosSelectedCustomer(null)
      setPosPaymentMethod("CASH")
      toast.info("Buyurtma tozalandi")
      return
    }

    const remaining = draftOrders.filter((o) => o.id !== orderIdToClose)
    setDraftOrders(remaining)

    if (activeDraftId === orderIdToClose) {
      const nextOrder = remaining[0]
      setActiveDraftId(nextOrder.id)
      setPosCart(nextOrder.cart || [])
      setPosCustomerName(nextOrder.customerName || "Zal Mijoz")
      setPosSelectedCustomer(nextOrder.selectedCustomer || null)
      setPosPaymentMethod(nextOrder.paymentMethod || "CASH")
      try {
        localStorage.setItem("fullfood_pos_active_draft_id", nextOrder.id)
      } catch (_) {}
    }

    try {
      localStorage.setItem("fullfood_pos_draft_orders_v2", JSON.stringify(remaining))
    } catch (_) {}

    toast.success("Buyurtma bekor qilindi")
    triggerHaptic("light")
  }

  const handleSearchCustomers = async (q: string) => {
    setCustomerSearchQuery(q)
    if (!q.trim()) {
      setCustomerSearchResults([])
      return
    }
    try {
      setIsSearchingCustomer(true)
      const res = await apiClient.get(`/users/search?q=${encodeURIComponent(q)}`)
      setCustomerSearchResults(res.data || [])
    } catch (_) {
      setCustomerSearchResults([])
    } finally {
      setIsSearchingCustomer(false)
    }
  }

  // POS Grid Columns State (6, 7, 8) - Default 6, remembered in localStorage
  const [posGridCols, setPosGridCols] = React.useState<6 | 7 | 8>(() => {
    try {
      const saved = localStorage.getItem("fullfood_pos_grid_cols")
      if (saved === "6" || saved === "7" || saved === "8") return Number(saved) as 6 | 7 | 8
    } catch (_) {}
    return 6
  })

  const handleSetPosGridCols = (cols: 6 | 7 | 8) => {
    triggerHaptic("light")
    setPosGridCols(cols)
    try {
      localStorage.setItem("fullfood_pos_grid_cols", String(cols))
    } catch (_) {}
  }

  // Ordered POS Categories with Drag and Drop Reordering
  const [orderedCategories, setOrderedCategories] = React.useState<Category[]>([])
  const [draggedCatIndex, setDraggedCatIndex] = React.useState<number | null>(null)
  const [dropInsertPosition, setDropInsertPosition] = React.useState<{ index: number; side: "left" | "right" | "top" | "bottom" } | null>(null)

  useEffect(() => {
    if (categories.length > 0) {
      const sorted = [...categories].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      setOrderedCategories(sorted)
      if (!posSelectedCategory || posSelectedCategory === "ALL" || posSelectedCategory === "POPULAR") {
        setPosSelectedCategory(sorted[0]?.id || "")
      }
    }
  }, [categories])

  const handleCategoryDragStart = (e: React.DragEvent, index: number) => {
    setDraggedCatIndex(index)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", String(index))
  }

  const handleCategoryDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const rect = e.currentTarget.getBoundingClientRect()
    const isVertical = window.innerWidth >= 1024
    let side: "left" | "right" | "top" | "bottom" = "left"
    if (isVertical) {
      const mouseY = e.clientY - rect.top
      side = mouseY < rect.height / 2 ? "top" : "bottom"
    } else {
      const mouseX = e.clientX - rect.left
      side = mouseX < rect.width / 2 ? "left" : "right"
    }
    if (
      !dropInsertPosition ||
      dropInsertPosition.index !== index ||
      dropInsertPosition.side !== side
    ) {
      setDropInsertPosition({ index, side })
    }
  }

  const handleCategoryDragEnd = () => {
    setDraggedCatIndex(null)
    setDropInsertPosition(null)
  }

  // Instant Insertion-Line Drop
  const handleCategoryDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault()
    e.stopPropagation()
    if (draggedCatIndex === null) {
      handleCategoryDragEnd()
      return
    }

    // Determine target side from indicator position or mouse position
    let side: "left" | "right" | "top" | "bottom" = "left"
    if (dropInsertPosition && dropInsertPosition.index === targetIndex) {
      side = dropInsertPosition.side
    } else {
      const rect = e.currentTarget.getBoundingClientRect()
      const isVertical = window.innerWidth >= 1024
      if (isVertical) {
        const mouseY = e.clientY - rect.top
        side = mouseY < rect.height / 2 ? "top" : "bottom"
      } else {
        const mouseX = e.clientX - rect.left
        side = mouseX < rect.width / 2 ? "left" : "right"
      }
    }

    const isBefore = side === "left" || side === "top"
    const targetSlot = isBefore ? targetIndex : targetIndex + 1
    const fromIndex = draggedCatIndex

    if (fromIndex === targetSlot || fromIndex === targetSlot - 1) {
      handleCategoryDragEnd()
      return
    }

    const previousOrder = [...orderedCategories]
    const nextCategories = [...orderedCategories]
    const [draggedItem] = nextCategories.splice(fromIndex, 1)
    const finalIndex = fromIndex < targetSlot ? targetSlot - 1 : targetSlot
    nextCategories.splice(finalIndex, 0, draggedItem)

    // CRITICAL FIX: Reassign sortOrder to every category so sorting never breaks or reverts!
    const updatedCategories = nextCategories.map((c, idx) => ({
      ...c,
      sortOrder: idx + 1,
    }))

    // 1. INSTANT UI UPDATE
    setOrderedCategories(updatedCategories)
    handleCategoryDragEnd()
    triggerHaptic("medium")

    // 2. Optimistic cache updates with new sortOrders
    queryClient.setQueryData(["cashierCategories"], updatedCategories)
    queryClient.setQueryData(["categories"], updatedCategories)
    queryClient.setQueryData(["adminCategories"], updatedCategories)

    // 3. Persist to server API
    try {
      const items = updatedCategories.map((c, idx) => ({ id: c.id, sortOrder: idx + 1 }))
      const res = await apiClient.put("/products/categories/reorder", { items })
      if (Array.isArray(res.data) && res.data.length > 0) {
        setOrderedCategories(res.data)
        queryClient.setQueryData(["cashierCategories"], res.data)
        queryClient.setQueryData(["categories"], res.data)
        queryClient.setQueryData(["adminCategories"], res.data)
      }
    } catch (err) {
      console.error("Kategoriyalarni qayta tartiblashda xatolik:", err)
      toast.error("Tartibni saqlashda xatolik yuz berdi")
      setOrderedCategories(previousOrder)
      queryClient.setQueryData(["cashierCategories"], previousOrder)
      queryClient.setQueryData(["categories"], previousOrder)
    }
  }

  // Hisoblangan sotuvlar statistikasi: barcha buyurtmalardagi mahsulotlar miqdori
  const productSalesStats = useMemo(() => {
    const idCountMap = new Map<string, number>()
    const nameCountMap = new Map<string, number>()

    if (Array.isArray(orders)) {
      for (const order of orders) {
        if (order.status === "CANCELLED") continue
        if (Array.isArray(order.items)) {
          for (const item of order.items) {
            const qty = Math.max(1, Number(item.quantity) || 1)
            if (item.productId) {
              idCountMap.set(item.productId, (idCountMap.get(item.productId) || 0) + qty)
            }
            if (item.name) {
              const normalizedName = item.name.trim().toLowerCase()
              nameCountMap.set(normalizedName, (nameCountMap.get(normalizedName) || 0) + qty)
            }
          }
        }
      }
    }

    return { idCountMap, nameCountMap }
  }, [orders])

  const getProductSoldTotal = (p: Product): number => {
    const fromId = productSalesStats.idCountMap.get(p.id) || 0
    const fromName = p.name ? productSalesStats.nameCountMap.get(p.name.trim().toLowerCase()) || 0 : 0
    const fromOrders = Math.max(fromId, fromName)
    const dbSoldCount = Number(p.soldCount) || 0
    return Math.max(fromOrders, dbSoldCount)
  }

  const filteredPosProducts = useMemo(() => {
    const list = products.filter((p) => {
      const matchesCategory =
        !posSelectedCategory ||
        p.categoryId === posSelectedCategory ||
        (p.category && (p.category.id === posSelectedCategory || p.category.name === posSelectedCategory))

      const matchesSearch =
        !posSearchQuery.trim() ||
        p.name.toLowerCase().includes(posSearchQuery.toLowerCase())

      return matchesCategory && matchesSearch
    })

    return list.sort((a, b) => {
      if (posSortBy === "SALES") {
        const soldA = getProductSoldTotal(a)
        const soldB = getProductSoldTotal(b)
        // 1. Eng ko'p sotilgan taomlar boshida
        if (soldB !== soldA) {
          return soldB - soldA
        }
        // 2. Agar sotuv teng bo'lsa, mashhur (isPopular) taomlar oldinroq
        if (a.isPopular !== b.isPopular) {
          return a.isPopular ? -1 : 1
        }
        return (a.name || "").localeCompare(b.name || "", "uz")
      } else if (posSortBy === "NAME") {
        return (a.name || "").localeCompare(b.name || "", "uz")
      } else if (posSortBy === "PRICE_ASC") {
        return (a.price || 0) - (b.price || 0)
      } else if (posSortBy === "PRICE_DESC") {
        return (b.price || 0) - (a.price || 0)
      }
      return 0
    })
  }, [products, posSelectedCategory, posSearchQuery, posSortBy, productSalesStats])

  // Kirim Modal State
  const [kirimProductId, setKirimProductId] = React.useState("")
  const [kirimQty, setKirimQty] = React.useState(20)
  const [kirimSupplier, setKirimSupplier] = React.useState("Parhez Somsa Seh")
  const [kirimNote, setKirimNote] = React.useState("Ertalabki yangi kirim")
  const [isSubmittingKirim, setIsSubmittingKirim] = React.useState(false)
  const [isSubmittingPos, setIsSubmittingPos] = React.useState(false)

  // Review Receipt Mutation
  const reviewReceiptMutation = useMutation({
    mutationFn: async ({ orderId, approved }: { orderId: string; approved: boolean }) => {
      return apiClient.post(`/orders/${orderId}/review-receipt`, { approved })
    },
    onMutate: async ({ orderId, approved }) => {
      await queryClient.cancelQueries({ queryKey: ["cashierOrders"] })
      const previousOrders = queryClient.getQueryData<Order[]>(["cashierOrders"])
      queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
        old.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: (approved ? "PREPARING" : "CANCELLED") as OrderStatus,
                paymentStatus: approved ? "PAID" : "REJECTED",
              }
            : o
        )
      )
      return { previousOrders }
    },
    onSuccess: (res, { approved }) => {
      triggerHaptic("success")
      if (res?.data?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
          old.map((o) => (o.id === res.data.id ? { ...o, ...res.data, items: res.data.items || o.items } : o))
        )
      }
      toast.success(approved ? "To'lov cheki tasdiqlandi! Buyurtma oshxonaga o'tkazildi." : "To'lov cheki rad etildi va buyurtma bekor qilindi.")
      const next = new URLSearchParams(searchParams)
      next.delete("receipt")
      setSearchParams(next)
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(["cashierOrders"], context.previousOrders)
      }
      toast.error("Xatolik: " + (err.response?.data?.message || err.message))
    },
  })

  // Confirm Balance Payment Mutation
  const confirmBalancePaymentMutation = useMutation({
    mutationFn: async (orderId: string) => {
      return apiClient.post(`/orders/${orderId}/confirm-balance-payment`, { performedBy: "Kassir" })
    },
    onMutate: async (orderId) => {
      await queryClient.cancelQueries({ queryKey: ["cashierOrders"] })
      const previousOrders = queryClient.getQueryData<Order[]>(["cashierOrders"])
      queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
        old.map((o) =>
          o.id === orderId
            ? { ...o, status: "PREPARING" as OrderStatus, paymentStatus: "PAID", isPaidFromBalance: true }
            : o
        )
      )
      return { previousOrders }
    },
    onSuccess: (res) => {
      triggerHaptic("success")
      if (res?.data?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
          old.map((o) => (o.id === res.data.id ? { ...o, ...res.data, items: res.data.items || o.items } : o))
        )
      }
      toast.success("Mijoz balansidan to'lov muvaffaqiyatli yechildi va buyurtma tasdiqlandi!")
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(["cashierOrders"], context.previousOrders)
      }
      toast.error("Xatolik: " + (err.response?.data?.message || err.message))
    },
  })

  // Dispatch Yandex Taxi
  const handleConfirmYandexDispatch = async () => {
    if (!yandexConfirmOrder) return
    try {
      setIsDispatchingYandex(true)
      const res = await apiClient.post(`/orders/${yandexConfirmOrder.id}/dispatch-yandex`)
      triggerHaptic("success")
      const updatedOrder = res.data?.order
      if (updatedOrder?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
          old.map((o) => (o.id === updatedOrder.id ? { ...o, ...updatedOrder, items: updatedOrder.items || o.items } : o))
        )
      } else {
        queryClient.invalidateQueries({ queryKey: ["cashierOrders"] })
      }
      toast.success("Yandex Taxi chaqirildi! Buyurtma holati: Yetkazilmoqda")
      const next = new URLSearchParams(searchParams)
      next.delete("yandex")
      setSearchParams(next)
    } catch (err) {
      console.error(err)
      toast.error("Yandex Taxi chaqirishda xatolik yuz berdi")
    } finally {
      setIsDispatchingYandex(false)
    }
  }

  // Status update mutation (Instant 0ms Optimistic Update)
  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: OrderStatus }) => {
      return apiClient.patch(`/orders/${orderId}/status`, { status })
    },
    onMutate: async ({ orderId, status }) => {
      triggerHaptic("light")
      await queryClient.cancelQueries({ queryKey: ["cashierOrders"] })
      const previousOrders = queryClient.getQueryData<Order[]>(["cashierOrders"])
      queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
        old.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status,
                paymentStatus:
                  status === "PREPARING" || status === "DELIVERING" || status === "COMPLETED"
                    ? "PAID"
                    : status === "CANCELLED"
                    ? "REJECTED"
                    : o.paymentStatus,
              }
            : o
        )
      )
      return { previousOrders }
    },
    onSuccess: (res, { status }) => {
      if (res?.data?.id) {
        queryClient.setQueryData<Order[]>(["cashierOrders"], (old = []) =>
          old.map((o) => (o.id === res.data.id ? { ...o, ...res.data, items: res.data.items || o.items } : o))
        )
      }
      const statusLabel = STATUS_CONFIG[status]?.label || status
      toast.success(`Buyurtma holati yangilandi: ${statusLabel}`)
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousOrders) {
        queryClient.setQueryData(["cashierOrders"], context.previousOrders)
      }
      toast.error("Holatni o'zgartirishda xatolik: " + (err.response?.data?.message || err.message))
    },
  })

  // POS Order submission
  const handlePosOrder = async () => {
    if (posCart.length === 0 || isSubmittingPos) return
    try {
      setIsSubmittingPos(true)
      const items = posCart.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        quantity: i.quantity,
        portionCount: 1,
        unitPrice: i.product.price,
      }))

      await apiClient.post("/orders", {
        userId: posSelectedCustomer?.id,
        customerName: posCustomerName,
        customerPhone: posSelectedCustomer?.phone || "+998 00 000 00 00",
        type: "DINE_IN",
        paymentMethod: posPaymentMethod,
        items,
      })

      triggerHaptic("success")

      if (draftOrders.length > 1) {
        const remaining = draftOrders.filter((o) => o.id !== activeDraftId)
        const nextOrder = remaining[0]
        setDraftOrders(remaining)
        setActiveDraftId(nextOrder.id)
        setPosCart(nextOrder.cart || [])
        setPosCustomerName(nextOrder.customerName || "Zal Mijoz")
        setPosSelectedCustomer(nextOrder.selectedCustomer || null)
        setPosPaymentMethod(nextOrder.paymentMethod || "CASH")
        try {
          localStorage.setItem("fullfood_pos_draft_orders_v2", JSON.stringify(remaining))
          localStorage.setItem("fullfood_pos_active_draft_id", nextOrder.id)
        } catch (_) {}
      } else {
        setPosCart([])
        setPosSelectedCustomer(null)
        setPosCustomerName("Zal Mijoz")
        setPosPaymentMethod("CASH")
        const resetDraft: PosDraftOrder = {
          id: "draft-1",
          orderNumber: 1,
          cart: [],
          customerName: "Zal Mijoz",
          selectedCustomer: null,
          paymentMethod: "CASH",
        }
        setDraftOrders([resetDraft])
        setActiveDraftId("draft-1")
        try {
          localStorage.setItem("fullfood_pos_draft_orders_v2", JSON.stringify([resetDraft]))
          localStorage.setItem("fullfood_pos_active_draft_id", "draft-1")
        } catch (_) {}
      }

      setCustomerSearchQuery("")
      setIsCustomerInputOpen(false)
      queryClient.invalidateQueries({ queryKey: ["cashierOrders"] })
      queryClient.invalidateQueries({ queryKey: ["cashierProducts"] })
      queryClient.invalidateQueries({ queryKey: ["userProfileLatest"] })
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] })
      toast.success("POS Buyurtma muvaffaqiyatli saqlandi! Chek Xprinterga yuborildi.")
      // Server (backend) DINE_IN buyurtma yaratilganda avtomatik ravishda uni Printer Agent orqali chop etishga yuboradi.
    } catch (err: any) {
      console.error(err)
      toast.error("Xatolik yuz berdi: " + (err.response?.data?.message || err.message))
    } finally {
      setIsSubmittingPos(false)
    }
  }

  // Kirim Submission
  const handleKirimSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!kirimProductId || kirimQty <= 0) {
      toast.warning("Mahsulot va miqdorni tanlang")
      return
    }

    try {
      setIsSubmittingKirim(true)
      await apiClient.post("/inventory/kirim", {
        productId: kirimProductId,
        quantity: kirimQty,
        supplier: kirimSupplier,
        note: kirimNote,
        createdBy: "Kassir (1-Kassa)",
      })

      triggerHaptic("success")
      refetchProducts()
      toast.success("Kirim muvaffaqiyatli qabul qilindi!")
      setKirimQty(20)
    } catch (err) {
      console.error(err)
      toast.error("Kirimda xatolik yuz berdi")
    } finally {
      setIsSubmittingKirim(false)
    }
  }

  const fixedProducts = products.filter((p) => p.type === "FIXED_COUNT")
  const pendingReviewOrders = orders.filter((o) => o.status === "PAYMENT_REVIEW")
  const posTotal = posCart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)

  const [ordersSearchQuery, setOrdersSearchQuery] = React.useState("")
  const [currentPage, setCurrentPage] = React.useState(1)
  const ORDERS_PER_PAGE = 24

  const STATUS_PRIORITY: Record<string, number> = {
    PAYMENT_REVIEW: 1, // Chek tekshirish - 1-o'rinda!
    PREPARING: 2,      // Oshxonada tayyorlanmoqda - 2-o'rinda!
    DELIVERING: 3,     // Kuryerda yetkazilmoqda - 3-o'rinda!
    PENDING_PAYMENT: 4,// To'lov kutilmoqda - 4-o'rinda!
    COMPLETED: 5,      // Yakunlangan - 5-o'rinda!
    CANCELLED: 6,      // Bekor qilingan - oxirida!
  }

  // Filtered and priority-sorted orders list
  const filteredOrders = useMemo(() => {
    let list = [...orders]

    // 1. Status or Type filter
    if (orderFilter === "BOT") list = list.filter((o) => o.type !== "DINE_IN")
    else if (orderFilter === "ZAL") list = list.filter((o) => o.type === "DINE_IN")
    else if (orderFilter === "REVIEW") list = list.filter((o) => o.status === "PAYMENT_REVIEW")
    else if (orderFilter === "PENDING_PAYMENT") list = list.filter((o) => o.status === "PENDING_PAYMENT")
    else if (orderFilter === "PREPARING") list = list.filter((o) => o.status === "PREPARING")
    else if (orderFilter === "DELIVERING") list = list.filter((o) => o.status === "DELIVERING")
    else if (orderFilter === "COMPLETED") list = list.filter((o) => o.status === "COMPLETED")
    else if (orderFilter === "CANCELLED") list = list.filter((o) => o.status === "CANCELLED")

    // 2. Search query filter
    if (ordersSearchQuery.trim()) {
      const q = ordersSearchQuery.toLowerCase().trim()
      list = list.filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(q) ||
          o.customerName?.toLowerCase().includes(q) ||
          o.customerPhone?.toLowerCase().includes(q) ||
          o.address?.toLowerCase().includes(q)
      )
    }

    const recentCutoffMs = Date.now() - 24 * 60 * 60 * 1000

    // 3. Logical business priority sorting:
    // Recent (last 24h) active orders come first by priority, so old historical orders don't bury today's live orders
    return list.sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime()
      const timeB = new Date(b.createdAt).getTime()
      const isRecentA = timeA >= recentCutoffMs
      const isRecentB = timeB >= recentCutoffMs

      if (isRecentA !== isRecentB) {
        return isRecentA ? -1 : 1
      }

      if (isRecentA && isRecentB) {
        const prioA = STATUS_PRIORITY[a.status] || 99
        const prioB = STATUS_PRIORITY[b.status] || 99
        if (prioA !== prioB) return prioA - prioB
      }

      return timeB - timeA
    })
  }, [orders, orderFilter, ordersSearchQuery])

  // Pagination calculation for high-performance rendering (60 FPS with 10,000+ orders)
  const totalPages = Math.ceil(filteredOrders.length / ORDERS_PER_PAGE) || 1
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ORDERS_PER_PAGE
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE)
  }, [filteredOrders, currentPage])

  return (
    <div className={`space-y-2 ${activeTab === "POS" ? "lg:h-full flex flex-col lg:min-h-0 lg:overflow-hidden pb-0" : "pb-16 lg:pb-0"}`}>
      {/* Top Banner & Tabs: Ultra-compact, single-line workstation header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-emerald-800 to-teal-900 text-white shadow-xs">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <Receipt className="h-4 w-4 text-emerald-300" />
          </div>
          <h2 className="text-xs sm:text-sm font-black tracking-tight whitespace-nowrap">Kassa POS</h2>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Printer status pill */}
          <button
            type="button"
            onClick={() => setPrinterSettingsOpen(true)}
            title={`${printerStatus.printerName} (${printerStatus.statusText}) - Sozlamalar va sinov cheki`}
            className={`px-2.5 py-1 rounded-xl border flex items-center gap-1.5 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 ${
              printerStatus.connected
                ? "bg-emerald-950/80 border-emerald-500/70 text-emerald-300 hover:bg-emerald-900 shadow-emerald-950/30"
                : "bg-rose-950/80 border-rose-500/70 text-rose-300 hover:bg-rose-900 shadow-rose-950/30"
            }`}
          >
            <div className="relative flex items-center justify-center">
              <Printer className={`h-3.5 w-3.5 ${printerStatus.connected ? "text-emerald-300" : "text-rose-300"}`} />
              <span
                className={`absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5 rounded-full ${
                  printerStatus.connected ? "bg-emerald-400" : "bg-rose-500"
                }`}
              />
            </div>
            <span className="text-[11px] font-bold">
              Xprinter:{" "}
              <span className={printerStatus.connected ? "text-emerald-200" : "text-rose-200 font-black"}>
                {printerStatus.connected ? "Ulangan" : "Ulanmagan"}
              </span>
            </span>
          </button>

          {/* Audio toggle button */}
          <button
            type="button"
            onClick={enableSound}
            title={audioReady && !soundBlocked ? "Ovoz faol (Test qilish uchun bosing)" : "Ovozni yoqish"}
            className={`px-2.5 py-1 rounded-xl border flex items-center gap-1.5 text-xs font-black transition-all ${
              audioReady && !soundBlocked
                ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900"
                : "bg-amber-500 text-white border-amber-400 animate-pulse shadow-md"
            }`}
          >
            {audioReady && !soundBlocked ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="text-[11px]">{audioReady && !soundBlocked ? "Ovoz Faol" : "Ovozni Yoqish"}</span>
          </button>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 p-0.5 bg-emerald-950/60 rounded-xl border border-emerald-700/50">
            <button
              onClick={() => setActiveTab("ORDERS")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-black transition-all ${
                activeTab === "ORDERS"
                  ? "bg-white text-emerald-950 shadow-md"
                  : "text-emerald-200 hover:text-white"
              }`}
            >
              Buyurtmalar {pendingReviewOrders.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-400 text-neutral-950 font-black">
                  {pendingReviewOrders.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("POS")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-black transition-all ${
                activeTab === "POS"
                  ? "bg-white text-emerald-950 shadow-md"
                  : "text-emerald-200 hover:text-white"
              }`}
            >
              Zal POS
            </button>
            <button
              onClick={() => setActiveTab("KIRIM")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-black transition-all ${
                activeTab === "KIRIM"
                  ? "bg-white text-emerald-950 shadow-md"
                  : "text-emerald-200 hover:text-white"
              }`}
            >
              Kirim Qabul
            </button>
            <button
              onClick={() => setActiveTab("STOPLIST")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1 ${
                activeTab === "STOPLIST"
                  ? "bg-white text-emerald-950 shadow-md"
                  : "text-emerald-200 hover:text-white"
              }`}
            >
              <span>Stop-List</span>
              {inactiveProductsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-500 text-white font-black">
                  {inactiveProductsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: ONLINE ORDERS & DISPATCH */}
      {activeTab === "ORDERS" && (
        <div className="space-y-5">
          {/* Header Controls: Filters + Search Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Status Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none flex-1 min-w-0">
              {[
                { id: "ALL", label: "Barchasi", count: orders.length },
                { id: "BOT", label: "📱 Telegram / Onlayn", count: orders.filter((o) => o.type !== "DINE_IN").length },
                { id: "ZAL", label: "🍽️ Zal (Kassa)", count: orders.filter((o) => o.type === "DINE_IN").length },
                { id: "REVIEW", label: "Chek tekshirish", count: pendingReviewOrders.length, alert: true },
                { id: "PENDING_PAYMENT", label: "To'lov kutilmoqda", count: orders.filter((o) => o.status === "PENDING_PAYMENT").length },
                { id: "PREPARING", label: "Oshxonada", count: orders.filter((o) => o.status === "PREPARING").length },
                { id: "DELIVERING", label: "Yetkazilmoqda", count: orders.filter((o) => o.status === "DELIVERING").length },
                { id: "COMPLETED", label: "Yakunlangan", count: orders.filter((o) => o.status === "COMPLETED").length },
                { id: "CANCELLED", label: "Bekor qilingan", count: orders.filter((o) => o.status === "CANCELLED").length },
              ].map((pill) => {
                const isActive = orderFilter === pill.id
                return (
                  <button
                    key={pill.id}
                    onClick={() => {
                      setOrderFilter(pill.id)
                      setCurrentPage(1)
                    }}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all ${
                      isActive
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                        : "bg-white text-neutral-700 hover:bg-neutral-100 border border-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:border-neutral-800"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <Badge
                      variant="secondary"
                      className={`text-[10px] px-1.5 py-0 h-4 ${
                        pill.alert && pill.count > 0 ? "bg-amber-500 text-white" : ""
                      }`}
                    >
                      {pill.count}
                    </Badge>
                  </button>
                )
              })}
            </div>

            {/* Instant Orders Search Bar */}
            <div className="relative w-full md:w-64 flex-shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={ordersSearchQuery}
                onChange={(e) => {
                  setOrdersSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Buyurtma #, mijoz, tel..."
                className="w-full pl-9 pr-8 py-2 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
              />
              {ordersSearchQuery && (
                <button
                  onClick={() => {
                    setOrdersSearchQuery("")
                    setCurrentPage(1)
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Orders Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedOrders.length === 0 ? (
              <div className="col-span-full py-16 text-center text-neutral-400 space-y-2 rounded-3xl border-2 border-dashed border-neutral-200 dark:border-neutral-800 p-6">
                <Receipt className="h-12 w-12 mx-auto opacity-30 text-emerald-600" />
                <p className="font-bold text-xs">Ushbu holat bo'yicha buyurtmalar yo'q</p>
              </div>
            ) : (
              paginatedOrders.map((order) => {
                const isPendingReview = order.status === "PAYMENT_REVIEW"

                return (
                  <div
                    key={order.id}
                    className={`p-4 rounded-3xl bg-white dark:bg-neutral-900 border transition-all flex flex-col justify-between space-y-3 shadow-xs ${
                      isPendingReview
                        ? "border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 shadow-amber-500/10"
                        : "border-neutral-200 dark:border-neutral-800"
                    }`}
                  >
                    {(() => {
                      const isDineIn = order.type === "DINE_IN"
                      const isPickup = order.type === "ONLINE_PICKUP"

                      return (
                        <>
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Badge className="bg-emerald-600 text-white font-bold text-xs">
                                  #{order.orderNumber}
                                </Badge>
                                {isDineIn ? (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                                    🍽️ ZAL (KASSA)
                                  </span>
                                ) : isPickup ? (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-700 flex items-center gap-1">
                                    🚶 OLIB KETISH
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1">
                                    📱 TELEGRAM YETKAZISH
                                  </span>
                                )}
                                {order.paymentMethod === "BALANCE" && (
                                  <span
                                    className={`text-[10px] font-black px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                                      order.isPaidFromBalance
                                        ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700"
                                        : "bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-700 animate-pulse"
                                    }`}
                                  >
                                    <Wallet className="h-3 w-3" />
                                    {order.isPaidFromBalance ? "BALANSDAN TO'LANGAN" : "BALANS (TASDIQLASH KUTILMOQDA)"}
                                  </span>
                                )}
                                {STATUS_CONFIG[order.status] && (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_CONFIG[order.status].bg} ${STATUS_CONFIG[order.status].text} ${STATUS_CONFIG[order.status].border}`}
                                  >
                                    {STATUS_CONFIG[order.status].label}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handlePrintOrder(order)
                                  }}
                                  className="h-7 w-7 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-600 flex items-center justify-center transition-all shadow-2xs group cursor-pointer"
                                  title="Xprinter chekini chiqarish (80mm)"
                                >
                                  <Printer className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-300 group-hover:text-white transition-colors" />
                                </button>
                                <span className="text-[11px] text-neutral-400 font-bold">
                                  {new Date(order.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>

                            <div>
                              <h4 className="font-black text-sm text-neutral-900 dark:text-white">
                                {isDineIn ? (order.customerName || "Zal mijozi") : order.customerName}
                              </h4>
                              {!isDineIn && order.customerPhone && order.customerPhone !== "+998 00 000 00 00" && (
                                <p className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                  {order.customerPhone}
                                </p>
                              )}
                              {!isDineIn && order.address && (
                                <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                  📍 {order.address}
                                </p>
                              )}
                              {order.notes && (
                                <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 bg-amber-50 dark:bg-amber-950/40 p-1.5 rounded-xl border border-amber-200/50">
                                  💬 {order.notes}
                                </p>
                              )}
                            </div>

                            {/* Items with visual Food Images */}
                            <div className="py-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                              {order.items?.map((it, idx) => {
                                const dishImage = getDishImage(it.productId)

                                return (
                                  <div
                                    key={idx}
                                    className="flex items-center gap-2.5 p-1.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60"
                                  >
                                    <div className="h-10 w-10 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-700 flex-shrink-0">
                                      <img
                                        src={dishImage}
                                        alt={it.name}
                                        className="h-full w-full object-cover"
                                      />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="font-bold text-xs text-neutral-900 dark:text-white truncate">
                                        {it.quantity}x {it.name}
                                      </p>
                                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-black">
                                        {(it.unitPrice * it.quantity).toLocaleString()} so'm
                                      </span>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>

                            {/* Container Packaging Breakdown if present */}
                            {!isDineIn && order.containersJson && (() => {
                              try {
                                const containers = typeof order.containersJson === "string"
                                  ? JSON.parse(order.containersJson)
                                  : order.containersJson

                                if (Array.isArray(containers) && containers.length > 0) {
                                  return (
                                    <div className="p-3 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                                          👥 Kishilar bo'yicha taqsimot ({containers.length} to'plam)
                                        </span>
                                        <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                                          Alohida paketlash
                                        </Badge>
                                      </div>

                                      <div className="space-y-2 divide-y divide-emerald-200/50 dark:divide-emerald-900/50">
                                        {containers.map((c: any, cIdx: number) => (
                                          <div key={cIdx} className="pt-1.5 first:pt-0 space-y-1">
                                            <div className="flex items-center justify-between">
                                              <span className="text-[11px] font-black text-emerald-950 dark:text-emerald-100">
                                                👤 {c.name || `${cIdx + 1}-Kishi to'plami`}
                                              </span>
                                              {c.label && (
                                                <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold bg-white dark:bg-neutral-900 px-1.5 py-0.5 rounded-md border border-emerald-200/50 dark:border-emerald-800">
                                                  {c.label}
                                                </span>
                                              )}
                                            </div>

                                            <div className="pl-2 space-y-0.5">
                                              {c.items && c.items.length > 0 ? (
                                                c.items.map((cItem: any, iIdx: number) => (
                                                  <div
                                                    key={iIdx}
                                                    className="flex items-center justify-between text-[11px] text-neutral-700 dark:text-neutral-300 font-medium"
                                                  >
                                                    <span>▫️ {cItem.name}</span>
                                                    <span className="font-bold text-emerald-800 dark:text-emerald-300">
                                                      {cItem.quantity} {cItem.unitName || "pors"}
                                                    </span>
                                                  </div>
                                                ))
                                              ) : (
                                                <span className="text-[10px] text-neutral-400 italic">
                                                  Bo'sh to'plam
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )
                                }
                              } catch (e) {
                                return null
                              }
                              return null
                            })()}
                          </div>

                          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-neutral-500 font-bold">Jami summa:</span>
                              <strong className="text-sm font-black text-neutral-900 dark:text-white">
                                {Number(order.totalAmount || 0).toLocaleString()} so'm
                              </strong>
                            </div>

                            {/* Receipt / Invoice & Soliq Printing Actions */}
                            <div className="flex items-center justify-between py-1 px-1.5 text-xs bg-neutral-50 dark:bg-neutral-800/40 rounded-xl gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handlePrintOrder(order)}
                                className="inline-flex items-center gap-1.5 font-bold text-xs text-neutral-700 dark:text-neutral-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                                title="Xprinter kassa cheki (80mm)"
                              >
                                <Printer className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Kassa Cheki (80mm)</span>
                              </button>

                              {order.receiptImageUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = new URLSearchParams(searchParams)
                                    next.set("receipt", order.id)
                                    setSearchParams(next)
                                  }}
                                  className="inline-flex items-center gap-1 font-bold text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 underline underline-offset-4 decoration-emerald-500/70 hover:decoration-emerald-700 transition-all cursor-pointer"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>To'lov rasmi</span>
                                </button>
                              )}
                            </div>

                            {/* Action buttons */}
                            {isDineIn ? (
                              order.status === "PREPARING" ? (
                                <Button
                                  onClick={() =>
                                    updateStatusMutation.mutate({
                                      orderId: order.id,
                                      status: "COMPLETED",
                                    })
                                  }
                                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black py-2.5 flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-98"
                                >
                                  <Check className="h-4 w-4" />
                                  <span>Mijozga berildi (Yakunlash)</span>
                                </Button>
                              ) : order.status === "COMPLETED" ? (
                                <div className="w-full text-center py-2 px-3 rounded-2xl border text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                                  ✅ Yakunlangan (Zalda iste'mol)
                                </div>
                              ) : (
                                renderStatusBadge(order.status)
                              )
                            ) : order.paymentMethod === "BALANCE" && !order.isPaidFromBalance && (order.status === "PENDING_PAYMENT" || order.status === "PAYMENT_REVIEW") ? (
                              <div className="space-y-2 p-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-black text-xs">
                                    <Wallet className="h-4 w-4 text-emerald-600" />
                                    <span>Mijoz Balansidan To'lov</span>
                                  </div>
                                  <span className="text-[10px] bg-emerald-200/60 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 font-bold px-2 py-0.5 rounded-full">
                                    Yetarli
                                  </span>
                                </div>
                                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                                  Tasdiqlansa, mijoz hisobidan <b>{Number(order.totalAmount || 0).toLocaleString()} so'm</b> avtomatik yechiladi.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                                  <Button
                                    disabled={confirmBalancePaymentMutation.isPending}
                                    onClick={() => confirmBalancePaymentMutation.mutate(order.id)}
                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black py-2 shadow-sm flex items-center justify-center gap-1"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Balansdan yechish</span>
                                  </Button>
                                  <Button
                                    variant="outline"
                                    disabled={updateStatusMutation.isPending}
                                    onClick={() => updateStatusMutation.mutate({ orderId: order.id, status: "PREPARING" })}
                                    className="w-full rounded-xl text-xs font-bold py-2 border-neutral-300 dark:border-neutral-700"
                                  >
                                    <span>Tashqarida to'landi</span>
                                  </Button>
                                </div>
                              </div>
                            ) : isPendingReview ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <Button
                                  onClick={() => {
                                    const next = new URLSearchParams(searchParams)
                                    next.set("receipt", order.id)
                                    setSearchParams(next)
                                  }}
                                  className="col-span-2 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl text-xs font-black py-2.5 flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-98"
                                >
                                  <Eye className="h-4 w-4" /> Chekni Tekshirish
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    reviewReceiptMutation.mutate({ orderId: order.id, approved: true })
                                  }
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-black h-8 gap-1"
                                >
                                  <Check className="h-3.5 w-3.5" /> Tasdiqlash
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    reviewReceiptMutation.mutate({ orderId: order.id, approved: false })
                                  }
                                  className="rounded-xl text-[11px] font-bold h-8 text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <X className="h-3.5 w-3.5" /> Rad etish
                                </Button>
                              </div>
                            ) : order.status === "PENDING_PAYMENT" ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <Button
                                  onClick={() =>
                                    updateStatusMutation.mutate({
                                      orderId: order.id,
                                      status: "PREPARING",
                                    })
                                  }
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black py-2 flex items-center justify-center gap-1 shadow-sm"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Oshxonaga</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={() =>
                                    updateStatusMutation.mutate({
                                      orderId: order.id,
                                      status: "CANCELLED",
                                    })
                                  }
                                  className="rounded-2xl text-xs font-bold py-2 text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <span>Bekor qilish</span>
                                </Button>
                              </div>
                            ) : order.status === "PREPARING" ? (
                              isPickup ? (
                                <Button
                                  onClick={() =>
                                    updateStatusMutation.mutate({
                                      orderId: order.id,
                                      status: "COMPLETED",
                                    })
                                  }
                                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black py-2.5 flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-98"
                                >
                                  <Check className="h-4 w-4" />
                                  <span>Mijoz olib ketdi (Yakunlash)</span>
                                </Button>
                              ) : (
                                <div className="flex gap-2">
                                  <Button
                                    onClick={() => {
                                      const next = new URLSearchParams(searchParams)
                                      next.set("yandex", order.id)
                                      setSearchParams(next)
                                    }}
                                    className="flex-1 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-bold py-2.5 flex items-center justify-center gap-1 shadow-sm"
                                  >
                                    <Car className="h-3.5 w-3.5" /> Yandex Chaqirish
                                  </Button>
                                  <Button
                                    variant="outline"
                                    onClick={() =>
                                      updateStatusMutation.mutate({
                                        orderId: order.id,
                                        status: "COMPLETED",
                                      })
                                    }
                                    className="rounded-2xl text-xs font-bold"
                                  >
                                    Yakunlash
                                  </Button>
                                </div>
                              )
                            ) : order.status === "DELIVERING" ? (
                              <Button
                                onClick={() =>
                                  updateStatusMutation.mutate({
                                    orderId: order.id,
                                    status: "COMPLETED",
                                  })
                                }
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold py-2.5 shadow-md"
                              >
                                Yetkazildi deb belgilash
                              </Button>
                            ) : (
                              renderStatusBadge(order.status)
                            )}

                            {/* Universal Status Switcher for Cashier & Admin */}
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-100 dark:border-neutral-800/80">
                              <span className="text-[10px] font-bold text-neutral-400">Holatni boshqarish:</span>
                              <select
                                value={order.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as OrderStatus
                                  if (nextStatus && nextStatus !== order.status) {
                                    updateStatusMutation.mutate({ orderId: order.id, status: nextStatus })
                                  }
                                }}
                                className="text-[11px] font-bold rounded-xl px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                              >
                                <option value="PENDING_PAYMENT">⏳ To'lov kutilmoqda</option>
                                <option value="PAYMENT_REVIEW">🧾 Chek tekshirilmoqda</option>
                                <option value="PREPARING">🍳 Oshxonada</option>
                                <option value="DELIVERING">🚖 Yetkazilmoqda</option>
                                <option value="COMPLETED">✅ Yakunlangan</option>
                                <option value="CANCELLED">❌ Bekor qilingan</option>
                              </select>
                            </div>
                          </div>
                        </>
                      )
                    })()}
                  </div>
                )
              })
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs">
              <div className="text-xs text-neutral-500 font-medium">
                Jami <b className="text-neutral-900 dark:text-white font-bold">{filteredOrders.length}</b> ta buyurtma • Sahifa {currentPage} / {totalPages}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl text-xs font-bold h-8"
                >
                  Oldingi
                </Button>

                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum = i + 1
                  if (totalPages > 5 && currentPage > 3) {
                    pageNum = Math.min(currentPage - 2 + i, totalPages - 4 + i)
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`h-8 w-8 p-0 rounded-xl text-xs font-black ${
                        currentPage === pageNum ? "bg-emerald-600 text-white shadow-sm" : ""
                      }`}
                    >
                      {pageNum}
                    </Button>
                  )
                })}

                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-xl text-xs font-bold h-8"
                >
                  Keyingi
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: IN-STORE POS CASHIER WITH VISUAL FOOD CARDS & CATEGORY FILTERS */}
      {activeTab === "POS" && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-stretch gap-3 sm:gap-4 xl:gap-5 relative lg:overflow-hidden pb-0">
          {/* ========================================================================= */}
          {/* 1. LEFT COLUMN: CATEGORIES COLUMN (TOP TO BOTTOM) */}
          {/* ========================================================================= */}
          <div className="w-full lg:w-32 xl:w-36 shrink-0 flex flex-col space-y-2 lg:h-full lg:max-h-full lg:overflow-hidden">
            <div className="flex items-center justify-between px-1 shrink-0">
              <span className="text-xs font-black text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-emerald-600" />
                Kategoriyalar
              </span>
              <span className="text-[10px] text-neutral-400 font-bold">
                {orderedCategories.length} ta
              </span>
            </div>

            {/* Category Cards: Horizontal scroll on mobile, Dedicated independent scroll on tablet/desktop */}
            {isCategoriesLoading ? (
              <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto pb-1 scrollbar-none flex-1 min-h-0">
                {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <Skeleton key={i} className="w-24 h-24 lg:w-full lg:h-[90px] xl:h-[96px] shrink-0 rounded-2xl" />
                ))}
              </div>
            ) : (
              <div
                className="flex lg:flex-col gap-2 sm:gap-2.5 overflow-x-auto lg:overflow-y-auto py-1 px-1.5 scrollbar-thin scrollbar-thumb-emerald-500/25 hover:scrollbar-thumb-emerald-500/45 snap-x flex-1 min-h-0 overscroll-contain"
                style={{ overscrollBehavior: "contain" }}
              >
                {orderedCategories.map((c, index) => {
                  const count = products.filter((p) => p.categoryId === c.id).length
                  const isSelected = posSelectedCategory === c.id
                  const isDragging = draggedCatIndex === index
                  const showLeftIndicator =
                    dropInsertPosition?.index === index &&
                    (dropInsertPosition.side === "left" || dropInsertPosition.side === "top") &&
                    draggedCatIndex !== null &&
                    draggedCatIndex !== index &&
                    draggedCatIndex !== index - 1
                  const showRightIndicator =
                    dropInsertPosition?.index === index &&
                    (dropInsertPosition.side === "right" || dropInsertPosition.side === "bottom") &&
                    draggedCatIndex !== null &&
                    draggedCatIndex !== index &&
                    draggedCatIndex !== index + 1

                  return (
                    <div
                      key={c.id}
                      onDragOver={(e) => handleCategoryDragOver(e, index)}
                      onDrop={(e) => handleCategoryDrop(e, index)}
                      className="relative shrink-0 flex items-center lg:block"
                    >
                      {/* Insertion Line Before */}
                      {showLeftIndicator && (
                        <div className="absolute -left-2 lg:left-0 lg:-top-1.5 top-0 bottom-0 lg:bottom-auto lg:right-0 z-30 flex items-center justify-center pointer-events-none">
                          <div className="w-1.5 lg:w-full h-full lg:h-1.5 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/80 animate-pulse flex lg:flex-row flex-col justify-between items-center p-0.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm ring-2 ring-white dark:ring-neutral-900" />
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm ring-2 ring-white dark:ring-neutral-900" />
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => handleCategoryDragStart(e, index)}
                        onDragEnd={handleCategoryDragEnd}
                        onClick={() => setPosSelectedCategory(c.id)}
                        className={`w-24 h-24 lg:w-full lg:h-[90px] xl:h-[96px] shrink-0 rounded-2xl relative overflow-hidden flex flex-col justify-between p-2 text-left transition-all active:scale-95 select-none cursor-grab active:cursor-grabbing snap-start group border-2 ${
                          isDragging
                            ? "opacity-25 scale-95 border-dashed border-emerald-400"
                            : isSelected
                            ? "border-emerald-500 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-500/30"
                            : "border-neutral-200/80 dark:border-neutral-800 hover:border-emerald-400/80 opacity-95 hover:opacity-100"
                        }`}
                      >
                        {/* 3D Icon Background */}
                        <img
                          src={getCategoryIconSrc(c)}
                          alt={c.name}
                          draggable={false}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = getImageUrl(c.imageUrl)
                          }}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 pointer-events-none select-none"
                        />

                        {/* Soft Gradient Overlay for text readability */}
                        <div className={`absolute inset-0 transition-colors pointer-events-none select-none ${
                          isSelected
                            ? "bg-gradient-to-t from-black/90 via-black/30 to-emerald-950/20"
                            : "bg-gradient-to-t from-black/90 via-black/35 to-transparent"
                        }`} />

                        {/* Top Row: Drag Handle & Count Badge */}
                        <div className="relative z-10 flex items-center justify-between w-full pointer-events-none select-none">
                          <div className="opacity-60 group-hover:opacity-100 transition-opacity drop-shadow-sm">
                            <GripVertical className="h-3 w-3 text-white" />
                          </div>
                          <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black shadow-xs ${
                            isSelected
                              ? "bg-emerald-600 text-white"
                              : "bg-black/65 backdrop-blur-md text-white"
                          }`}>
                            {count} ta
                          </span>
                        </div>

                        {/* Bottom Label: Category Name */}
                        <div className="relative z-10 pointer-events-none select-none">
                          <span className="text-[11px] sm:text-xs font-black text-white block leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] truncate">
                            {c.name}
                          </span>
                        </div>
                      </button>

                      {/* Insertion Line After */}
                      {showRightIndicator && (
                        <div className="absolute -right-2 lg:right-0 lg:-bottom-1.5 top-0 bottom-0 lg:top-auto lg:left-0 z-30 flex items-center justify-center pointer-events-none">
                          <div className="w-1.5 lg:w-full h-full lg:h-1.5 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/80 animate-pulse flex lg:flex-row flex-col justify-between items-center p-0.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm ring-2 ring-white dark:ring-neutral-900" />
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm ring-2 ring-white dark:ring-neutral-900" />
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* 2. CENTER COLUMN: MAIN PRODUCTS GRID */}
          {/* ========================================================================= */}
          <div className="flex-1 w-full min-w-0 flex flex-col lg:h-full lg:max-h-full space-y-2.5 lg:overflow-hidden">
            {/* Compact POS Controls Toolbar (Single slim row, zero wasted height) */}
            <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap pb-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Grid Column Switcher (6, 7, 8 qator) */}
                <div className="flex items-center bg-white dark:bg-neutral-900 p-0.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 shadow-2xs">
                  <div className="flex items-center gap-1 pl-1.5 pr-1 text-neutral-400">
                    <LayoutGrid className="h-3 w-3" />
                    <span className="text-[9px] font-black uppercase tracking-wider hidden md:inline-block">
                      {t.posColsWord || "Qator"}:
                    </span>
                  </div>
                  {([6, 7, 8] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() => handleSetPosGridCols(cols)}
                      className={`px-2 py-0.5 rounded-lg text-xs font-black transition-all ${
                        posGridCols === cols
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                      }`}
                      title={`${cols} qator`}
                    >
                      {cols}
                    </button>
                  ))}
                </div>

                {/* Sort Mode Buttons */}
                <div className="flex items-center bg-white dark:bg-neutral-900 p-0.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setPosSortBy("SALES")}
                    className={`px-2 py-0.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all ${
                      posSortBy === "SALES"
                        ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs"
                        : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                    title="Top taomlar birinchi"
                  >
                    <Flame className="h-3 w-3 fill-current" />
                    <span>Top</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosSortBy((prev) => (prev === "PRICE_ASC" ? "PRICE_DESC" : "PRICE_ASC"))}
                    className={`px-2 py-0.5 rounded-lg text-xs font-black flex items-center gap-0.5 transition-all ${
                      posSortBy === "PRICE_ASC" || posSortBy === "PRICE_DESC"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                    title="Narxi bo'yicha"
                  >
                    <span>Narx {posSortBy === "PRICE_DESC" ? "↓" : "↑"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosSortBy("NAME")}
                    className={`px-2 py-0.5 rounded-lg text-xs font-black transition-all ${
                      posSortBy === "NAME"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                    title="Alifbo (A-Z)"
                  >
                    A-Z
                  </button>
                </div>

                {/* Quick Stop-List Button */}
                <button
                  type="button"
                  onClick={() => setActiveTab("STOPLIST")}
                  className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 border shadow-2xs transition-all active:scale-95 ${
                    inactiveProductsCount > 0
                      ? "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                      : "bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800"
                  }`}
                  title="Stop-List"
                >
                  <Ban className="h-3 w-3 text-red-500" />
                  <span className="hidden sm:inline">Stop-List</span>
                  <span className={`px-1.5 py-0.1 rounded-full text-[9px] font-black ${
                    inactiveProductsCount > 0 ? "bg-red-500 text-white" : "bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                  }`}>
                    {inactiveProductsCount}
                  </span>
                </button>
              </div>

              {/* Quick Search Input */}
              <div className="relative w-44 sm:w-56">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="text"
                  value={posSearchQuery}
                  onChange={(e) => setPosSearchQuery(e.target.value)}
                  placeholder={t.posSearchDish || "Taom qidirish..."}
                  className="w-full pl-8 pr-7 py-1 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:ring-1 focus:ring-emerald-500 shadow-2xs"
                />
                {posSearchQuery && (
                  <button
                    onClick={() => setPosSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Products Grid Area with Independent Scroll */}
            <div
              className="flex-1 min-h-0 lg:overflow-y-auto overscroll-contain pr-1 scrollbar-thin scrollbar-thumb-emerald-500/20 hover:scrollbar-thumb-emerald-500/40"
              style={{ overscrollBehavior: "contain" }}
            >
              {/* Products Grid */}
              {isProductsLoading ? (
              <div
                className="grid gap-2"
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${posGridCols}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: posGridCols * 2 }).map((_, i) => (
                  <div key={i} className="rounded-2xl border border-neutral-100 dark:border-neutral-800 p-2 space-y-2 bg-white dark:bg-neutral-900">
                    <Skeleton className="h-24 w-full rounded-xl" />
                    <Skeleton className="h-3.5 w-3/4 rounded-md" />
                    <div className="flex items-center justify-between pt-1">
                      <Skeleton className="h-3.5 w-1/3 rounded-md" />
                      <Skeleton className="h-6 w-6 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredPosProducts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-800 p-10 text-center space-y-2 bg-white dark:bg-neutral-900">
                <Package className="h-8 w-8 text-neutral-300 dark:text-neutral-600 mx-auto" />
                <p className="text-xs font-bold text-neutral-600 dark:text-neutral-400">
                  {t.noDishesFound || "Ushbu kategoriya yoki qidiruv bo'yicha taom topilmadi"}
                </p>
                <button
                  onClick={() => {
                    setPosSelectedCategory(orderedCategories[0]?.id || "")
                    setPosSearchQuery("")
                  }}
                  className="text-xs text-emerald-600 font-bold underline"
                >
                  {t.clearFilter || "Filterni tozalash"}
                </button>
              </div>
            ) : (
              <div
                className={`grid ${
                  posGridCols === 8 ? "gap-1.5" : posGridCols === 7 ? "gap-1.5" : "gap-2"
                }`}
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${posGridCols}, minmax(0, 1fr))`,
                }}
              >
                {filteredPosProducts.map((p, pIndex) => {
                  const inCartItem = posCart.find((i) => i.product.id === p.id)
                  const qty = inCartItem?.quantity || 0
                  const soldTotal = getProductSoldTotal(p)

                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        triggerHaptic("light")
                        setPosCart((prev) => {
                          const ex = prev.find((i) => i.product.id === p.id)
                          if (ex) {
                            return prev.map((i) =>
                              i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i
                            )
                          }
                          return [...prev, { product: p, quantity: 1 }]
                        })
                      }}
                      className={`${
                        posGridCols >= 7 ? "rounded-xl" : "rounded-2xl"
                      } bg-white dark:bg-neutral-900 border overflow-hidden cursor-pointer transition-all shadow-xs flex flex-col justify-between group active:scale-98 ${
                        qty > 0
                          ? "border-emerald-600 ring-2 ring-emerald-500/30 shadow-md"
                          : "border-neutral-200 dark:border-neutral-800 hover:border-emerald-500"
                      }`}
                    >
                      {/* Visual Dish Image Header: Large, prominent, clear */}
                      <div
                        className={`relative w-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden ${
                          posGridCols === 8
                            ? "h-18 sm:h-20"
                            : posGridCols === 7
                            ? "h-20 sm:h-22"
                            : "h-22 sm:h-25"
                        }`}
                      >
                        <img
                          src={getImageUrl(p.imageUrl)}
                          alt={p.name}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = "/logo.jpg"
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                        <div className="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 flex flex-wrap items-center gap-0.5 pointer-events-none z-10 max-w-[85%]">
                          <span
                            className={`${
                              posGridCols >= 7 ? "text-[8px] px-0.8 py-0.1" : "text-[8.5px] px-1 py-0.1"
                            } font-black rounded-md bg-black/60 text-white backdrop-blur-md`}
                          >
                            {p.calories} kkal
                          </span>
                          {soldTotal > 0 ? (
                            <span
                              className={`${
                                posGridCols >= 7 ? "text-[8px] px-0.8 py-0.1" : "text-[8.5px] px-1 py-0.1"
                              } font-black rounded-md ${
                                pIndex === 0
                                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs ring-1 ring-white/40"
                                  : "bg-emerald-600/90 text-white backdrop-blur-md"
                              } flex items-center gap-0.5`}
                              title={`${soldTotal} ta sotilgan`}
                            >
                              <Flame className="h-2 w-2 fill-current" />
                              {soldTotal} ta
                            </span>
                          ) : p.isPopular ? (
                            <span
                              className={`${
                                posGridCols >= 7 ? "text-[8px] px-0.8 py-0.1" : "text-[8.5px] px-1 py-0.1"
                              } font-black rounded-md bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-md flex items-center gap-0.5`}
                            >
                              <Flame className="h-2 w-2 fill-white" />
                              Top
                            </span>
                          ) : null}
                        </div>

                        {/* Fast 1-tap Stop-List Toggle Button on Card Image */}
                        {qty === 0 && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleProductActive(p.id, e)}
                            disabled={togglingProductId === p.id}
                            className={`absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-20 h-4.5 sm:h-5 px-1 sm:px-1.5 rounded-lg backdrop-blur-md flex items-center gap-0.5 font-bold text-[8px] sm:text-[8.5px] shadow-md transition-all active:scale-90 ${
                              p.isActive === false
                                ? "bg-red-600 text-white hover:bg-red-700 ring-1 ring-white/50"
                                : "bg-black/50 text-white/80 hover:bg-black/80 hover:text-white"
                            }`}
                            title={p.isActive === false ? "Sotuvga chiqarish (Faollashtirish)" : "Stop-listga kiritish (Nofaol qilish)"}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${p.isActive === false ? "bg-white" : "bg-emerald-400"}`} />
                            <span className={posGridCols >= 7 ? "hidden sm:inline" : ""}>{p.isActive === false ? "Stop" : "Faol"}</span>
                          </button>
                        )}

                        {qty > 0 && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-20 flex items-center bg-emerald-600 text-white rounded-full shadow-lg ring-1.5 ring-white dark:ring-neutral-900 p-0.5 animate-in zoom-in-50"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                triggerHaptic("light")
                                setPosCart((prev) => {
                                  const existing = prev.find((i) => i.product.id === p.id)
                                  if (!existing) return prev
                                  if (existing.quantity <= 1) {
                                    return prev.filter((i) => i.product.id !== p.id)
                                  }
                                  return prev.map((i) =>
                                    i.product.id === p.id ? { ...i, quantity: i.quantity - 1 } : i
                                  )
                                })
                              }}
                              className="h-4.5 w-4.5 sm:h-5 sm:w-5 rounded-full hover:bg-emerald-700 active:scale-90 flex items-center justify-center text-white transition-all"
                              title="Kamaytirish (-)"
                            >
                              <Minus className="h-2.5 w-2.5 stroke-[3]" />
                            </button>

                            <span className="px-0.5 sm:px-1 text-[10px] sm:text-[11px] font-black min-w-[12px] sm:min-w-[14px] text-center select-none">
                              {qty}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                triggerHaptic("light")
                                setPosCart((prev) => {
                                  return prev.map((i) =>
                                    i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i
                                  )
                                })
                              }}
                              className="h-4.5 w-4.5 sm:h-5 sm:w-5 rounded-full hover:bg-emerald-700 active:scale-90 flex items-center justify-center text-white transition-all"
                              title="Ko'paytirish (+)"
                            >
                              <Plus className="h-2.5 w-2.5 stroke-[3]" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Dish Info: Large BOLD name and Price */}
                      <div className={`${posGridCols >= 7 ? "p-1 sm:p-1.5 space-y-0.5" : "p-1.5 space-y-0.5"}`}>
                        <h4
                          className={`font-black ${
                            posGridCols === 8
                              ? "text-[9.5px] leading-tight"
                              : posGridCols === 7
                              ? "text-[10px] leading-tight"
                              : "text-[11px] leading-tight"
                          } text-neutral-900 dark:text-white line-clamp-1`}
                          title={p.name}
                        >
                          {p.name}
                        </h4>
                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <span className={`font-black ${
                            posGridCols === 8
                              ? "text-[9.5px]"
                              : posGridCols === 7
                              ? "text-[10px]"
                              : "text-[10.5px] sm:text-xs"
                          } text-emerald-700 dark:text-emerald-400`}>
                            {p.price.toLocaleString()} so'm
                          </span>
                          {p.unit?.name && (
                            <span className="text-[8.5px] text-neutral-400 font-semibold truncate">
                              {p.unit.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 3. RIGHT COLUMN: POS CART SIDEBAR */}
          {/* ========================================================================= */}
          <div className="w-full lg:w-[290px] xl:w-[315px] 2xl:w-[335px] shrink-0 flex flex-col lg:h-full lg:max-h-full gap-2 lg:overflow-hidden">
            {/* Top Standalone Action Card: Buyurtmani Saqlash & To'lov Turi */}
            <div className="shrink-0 p-2 sm:p-2.5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm flex flex-col gap-2">
              <Button
                type="button"
                onClick={handlePosOrder}
                disabled={posCart.length === 0 || isSubmittingPos}
                className={`w-full py-3 px-3.5 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-98 cursor-pointer ${
                  posCart.length > 0 && !isSubmittingPos
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30"
                    : "bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed shadow-none"
                }`}
              >
                {isSubmittingPos ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 stroke-[3]" />
                )}
                <span className="truncate">{isSubmittingPos ? "Saqlanmoqda..." : (t.posSaveOrder || "Buyurtmani Saqlash")}</span>
                {posCart.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-black shrink-0">
                    {posTotal.toLocaleString()} so'm
                  </span>
                )}
              </Button>

              {/* Payment Method Selector directly underneath Save Button */}
              <div className="grid grid-cols-3 gap-1.5 bg-neutral-100/90 dark:bg-neutral-800/90 p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light")
                    setPosPaymentMethod("CASH")
                  }}
                  className={`py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 ${
                    posPaymentMethod === "CASH"
                      ? "bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-xs ring-1 ring-emerald-500/25"
                      : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-white"
                  }`}
                >
                  <span>💵</span>
                  <span>{t.cashPayment || "Naqd"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light")
                    setPosPaymentMethod("TERMINAL")
                  }}
                  className={`py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 ${
                    posPaymentMethod === "TERMINAL"
                      ? "bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-xs ring-1 ring-emerald-500/25"
                      : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-white"
                  }`}
                >
                  <span>💳</span>
                  <span>{t.terminalPayment || "Terminal"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light")
                    if (!posSelectedCustomer) {
                      setIsCustomerInputOpen(true)
                      toast.info("Balansdan to'lash uchun avval mijozni qidirib tanlang")
                      return
                    }
                    const bal = Number(posSelectedCustomer.balance || 0)
                    if (bal < posTotal) {
                      toast.warning(`Mijoz balansida mablag' yetarli emas (${bal.toLocaleString()} so'm)`)
                      return
                    }
                    setPosPaymentMethod("BALANCE")
                  }}
                  className={`py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 ${
                    posPaymentMethod === "BALANCE"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : posSelectedCustomer && Number(posSelectedCustomer.balance || 0) >= posTotal
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500/20"
                      : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-white"
                  }`}
                >
                  <Wallet className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {posSelectedCustomer
                      ? `Balans (${Number(posSelectedCustomer.balance || 0).toLocaleString()})`
                      : "Balans"}
                  </span>
                </button>
              </div>
            </div>

            {/* Multi-Order Tabs Card (Clean rounded badges with gap) */}
            <div className="shrink-0 p-2 sm:p-2.5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm flex items-center justify-between gap-2 overflow-hidden">
              <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                {/* Order Badges List */}
                <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 px-0.5 no-scrollbar">
                  {draftOrders.map((order) => {
                    const isActive = order.id === activeDraftId
                    const currentItems = isActive ? posCart : order.cart
                    const itemCount = currentItems.reduce((s, i) => s + i.quantity, 0)
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => switchToDraftOrder(order.id)}
                        title={`${order.orderNumber}-buyurtma${itemCount > 0 ? ` (${itemCount} ta taom)` : ""}`}
                        className={`group relative flex items-center justify-center rounded-full transition-all duration-150 cursor-pointer select-none shrink-0 h-8 w-8 ${
                          isActive
                            ? "bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/50 font-black"
                            : "bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-bold border border-neutral-200/80 dark:border-neutral-700/80"
                        }`}
                      >
                        <span className="text-xs font-black tracking-tight">{order.orderNumber}</span>
                        {itemCount > 0 && (
                          <span
                            className={`absolute -top-1 -right-1 h-3.5 min-w-3.5 px-1 rounded-full text-[9px] font-black flex items-center justify-center ring-1 ring-white dark:ring-neutral-900 ${
                              isActive
                                ? "bg-amber-400 text-neutral-950 font-black"
                                : "bg-emerald-500 text-white"
                            }`}
                          >
                            {itemCount}
                          </span>
                        )}
                      </button>
                    )
                  })}

                  {/* '+' Add New Order Button */}
                  <button
                    type="button"
                    onClick={addNewDraftOrder}
                    title="Yangi buyurtma qo'shish"
                    className="relative h-8 w-8 rounded-full border border-dashed border-emerald-500/70 hover:border-emerald-600 bg-emerald-50/70 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black transition-all active:scale-95 shadow-xs shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4 stroke-[3]" />
                  </button>
                </div>
              </div>

              {/* Close / Remove Active Order Button Only */}
              {draftOrders.length > 1 && (
                <button
                  type="button"
                  onClick={() => closeDraftOrder(activeDraftId)}
                  title="Ushbu buyurtmani yopish"
                  className="h-7 w-7 rounded-full flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0 ml-auto"
                >
                  <X className="h-4 w-4 stroke-[2.5]" />
                </button>
              )}
            </div>

            {/* Cart Card */}
            <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-3.5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm overflow-hidden">
              {/* Compact Cart Header (Ultra-slim, single line) */}
              <div className="flex items-center justify-between shrink-0 mb-1.5 px-0.5">
                <span className="text-xs font-black text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Savatcha</span>
                  {posCart.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                      {posCart.reduce((s, i) => s + i.quantity, 0)}
                    </span>
                  )}
                </span>

                {posCart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("medium")
                      setPosCart([])
                    }}
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 hover:underline px-1 py-0.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Tozalash</span>
                  </button>
                )}
              </div>

              {/* Collapsible Customer Selection & Table Info (Hidden by default, slides down on click) */}
              <div className="shrink-0 mb-2">
                <button
                  type="button"
                  onClick={() => setIsCustomerInputOpen((prev) => !prev)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                    isCustomerInputOpen
                      ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-500/40 ring-1 ring-emerald-500/20"
                      : "bg-neutral-50 dark:bg-neutral-800/60 hover:bg-neutral-100 dark:hover:bg-neutral-800 border-neutral-200/70 dark:border-neutral-700/80"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="truncate text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {posSelectedCustomer ? (
                        <span className="text-emerald-700 dark:text-emerald-300">
                          👤 {posSelectedCustomer.fullName || posSelectedCustomer.username}
                        </span>
                      ) : posCustomerName && posCustomerName !== "Zal Mijoz" ? (
                        <span>📍 {posCustomerName}</span>
                      ) : (
                        <span className="text-neutral-500 dark:text-neutral-400 font-medium">
                          Mijoz / Stol: <strong className="text-neutral-700 dark:text-neutral-300">Zal Mijoz</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 text-neutral-400 ml-1">
                    <span className="text-[10px] font-semibold hidden sm:inline">
                      {isCustomerInputOpen ? "Yopish" : "Tanlash"}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isCustomerInputOpen ? "rotate-180 text-emerald-600" : ""
                      }`}
                    />
                  </div>
                </button>

                {/* Expandable panel sliding down from top */}
                {isCustomerInputOpen && (
                  <div className="mt-1.5 p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/90 border border-emerald-500/30 shadow-md space-y-2 animate-in slide-in-from-top-2 fade-in duration-150">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1">
                        <span>Mijoz yoki Stol</span>
                      </span>
                      {posSelectedCustomer && (
                        <button
                          type="button"
                          onClick={() => {
                            setPosSelectedCustomer(null)
                            setPosCustomerName("Zal Mijoz")
                            if (posPaymentMethod === "BALANCE") setPosPaymentMethod("CASH")
                          }}
                          className="text-[10px] text-rose-500 font-bold hover:underline"
                        >
                          Tozalash
                        </button>
                      )}
                    </div>

                    {posSelectedCustomer ? (
                      <div className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-500/40 space-y-1 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs text-neutral-900 dark:text-white truncate">
                            👤 {posSelectedCustomer.fullName || posSelectedCustomer.username}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-bold">
                            {posSelectedCustomer.phone || ""}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-neutral-100 dark:border-neutral-800">
                          <span className="text-neutral-400">Shaxsiy balans:</span>
                          <strong className="text-emerald-600 dark:text-emerald-400 font-black">
                            {Number(posSelectedCustomer.balance || 0).toLocaleString()} so'm
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {/* Quick Walk-in Note (e.g. 1-Stol / Zal Mijoz) */}
                        <div>
                          <label className="text-[10px] font-bold text-neutral-400 mb-0.5 block">Stol yoki mijoz nomi:</label>
                          <input
                            type="text"
                            value={posCustomerName}
                            onChange={(e) => setPosCustomerName(e.target.value)}
                            placeholder="Masalan: 1-Stol yoki Ism"
                            className="w-full text-xs font-semibold px-2.5 py-1.5 border border-neutral-200 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        {/* Live search for registered customer */}
                        <div className="relative">
                          <label className="text-[10px] font-bold text-neutral-400 mb-0.5 block">Ro'yxatdan o'tgan mijozni qidirish:</label>
                          <div className="relative">
                            {isSearchingCustomer ? (
                              <Loader2 className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-emerald-600" />
                            ) : (
                              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                            )}
                            <input
                              type="text"
                              value={customerSearchQuery}
                              onChange={(e) => {
                                setCustomerSearchQuery(e.target.value)
                                handleSearchCustomers(e.target.value)
                              }}
                              placeholder="Ism yoki telefon..."
                              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-white outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          {/* Dropdown search results */}
                          {customerSearchResults.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl shadow-xl max-h-44 overflow-y-auto p-1 space-y-1">
                              {customerSearchResults.map((cust) => (
                                <button
                                  key={cust.id}
                                  type="button"
                                  onClick={() => {
                                    setPosSelectedCustomer(cust)
                                    setPosCustomerName(cust.fullName || cust.username || "Mijoz")
                                    setCustomerSearchQuery("")
                                    setCustomerSearchResults([])
                                    if (Number(cust.balance || 0) >= posTotal) {
                                      setPosPaymentMethod("BALANCE")
                                    }
                                    setIsCustomerInputOpen(false)
                                    triggerHaptic("light")
                                  }}
                                  className="w-full p-2 text-left rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between text-xs transition-colors"
                                >
                                  <div className="min-w-0 flex-1 pr-2">
                                    <p className="font-bold text-neutral-900 dark:text-white truncate">
                                      {cust.fullName || cust.username}
                                    </p>
                                    <span className="text-[10px] text-neutral-400">
                                      {cust.phone || (cust.telegramId ? `ID: ${cust.telegramId}` : "")}
                                    </span>
                                  </div>
                                  <span className="font-black text-[11px] text-emerald-600 flex-shrink-0">
                                    {Number(cust.balance || 0).toLocaleString()} so'm
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={() => setIsCustomerInputOpen(false)}
                        className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 px-2 py-0.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        Tayyor ✓
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Cart items list (Scrollable area) */}
              <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-emerald-500/20 hover:scrollbar-thumb-emerald-500/40 overscroll-contain">
                {posCart.length === 0 ? (
                  <div className="text-center py-8 space-y-2 rounded-2xl border border-dashed border-neutral-200 dark:border-neutral-800">
                    <Package className="h-8 w-8 mx-auto text-neutral-300 dark:text-neutral-700" />
                    <p className="text-xs text-neutral-400 font-medium">
                      {t.posNoDishSelected || "Taom tanlanmagan"}
                    </p>
                    <span className="text-[10px] text-neutral-400 block">Menyudan taom ustiga bosing</span>
                  </div>
                ) : (
                  posCart.map((item) => {
                    const dishImage = getDishImage(item.product.id)

                    return (
                      <div
                        key={item.product.id}
                        className="flex items-center justify-between gap-2 p-1.5 sm:p-2 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 transition-all shadow-2xs"
                      >
                        <div className="h-10 w-10 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-700 flex-shrink-0">
                          <img
                            src={dishImage}
                            alt={item.product.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-xs text-neutral-900 dark:text-white truncate">
                            {item.product.name}
                          </p>
                          <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                            {(item.product.price * item.quantity).toLocaleString()} so'm
                          </span>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPosCart((prev) =>
                                prev
                                  .map((i) =>
                                    i.product.id === item.product.id
                                      ? { ...i, quantity: i.quantity - 1 }
                                      : i
                                  )
                                  .filter((i) => i.quantity > 0)
                              )
                            }
                            className="h-6 w-6 rounded-lg bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 flex items-center justify-center font-bold text-xs active:scale-95 transition-colors"
                          >
                            <Minus className="h-2.5 w-2.5" />
                          </button>
                          <span className="w-4 text-center font-black text-xs">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPosCart((prev) =>
                                prev.map((i) =>
                                  i.product.id === item.product.id
                                    ? { ...i, quantity: i.quantity + 1 }
                                    : i
                                )
                              )
                            }
                            className="h-6 w-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center font-bold text-xs shadow-xs active:scale-95 transition-colors"
                          >
                            <Plus className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Cart Footer summary (Ultra-compact, takes minimal vertical space) */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 shrink-0 mt-auto flex items-center justify-between text-xs">
                <div className="flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold">{t.totalPayment || "Jami"}:</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-neutral-800 font-bold">
                    {posPaymentMethod === "TERMINAL" ? "💳 Terminal" : posPaymentMethod === "BALANCE" ? "👛 Balans" : "💵 Naqd"}
                  </span>
                </div>
                <span className="text-emerald-600 dark:text-emerald-400 text-sm sm:text-base font-black">
                  {posTotal.toLocaleString()} so'm
                </span>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 4. MOBILE FLOATING ACTION BAR (HIDDEN ON DESKTOP TO PREVENT FOOTER COLLISION) */}
          {/* ========================================================================= */}
          {posCart.length > 0 && (
            <div className="fixed bottom-20 left-3 right-3 z-40 lg:hidden bg-neutral-900/95 dark:bg-black/95 text-white p-3 sm:p-3.5 rounded-3xl border border-emerald-500/60 shadow-2xl shadow-emerald-950/50 backdrop-blur-xl flex items-center justify-between gap-3 animate-in slide-in-from-bottom duration-300 ring-2 ring-emerald-500/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-black text-sm shadow-md shrink-0">
                  {posCart.reduce((s, i) => s + i.quantity, 0)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[11px] text-emerald-300 font-bold truncate">
                      {posCart.length} xil taom
                    </p>
                    <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-white/10 text-neutral-300 font-semibold uppercase">
                      {posPaymentMethod === "TERMINAL" ? "💳 Terminal" : posPaymentMethod === "BALANCE" ? "👛 Balans" : "💵 Naqd"}
                    </span>
                  </div>
                  <strong className="text-sm sm:text-base font-black text-white tracking-tight block truncate">
                    {posTotal.toLocaleString()} so'm
                  </strong>
                </div>
              </div>

              <Button
                onClick={handlePosOrder}
                disabled={isSubmittingPos}
                className="bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-black text-xs sm:text-sm px-5 py-3 rounded-2xl shadow-lg shadow-emerald-500/30 active:scale-95 transition-all flex items-center gap-1.5 shrink-0 border-none cursor-pointer"
              >
                {isSubmittingPos ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 stroke-[3]" />
                )}
                <span>{isSubmittingPos ? "Saqlanmoqda..." : (t.posSaveOrder || "Buyurtmani Saqlash")}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KIRIM INVENTORY */}
      {activeTab === "KIRIM" && (
        <div className="max-w-xl mx-auto p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4 shadow-xs">
          <h3 className="font-black text-sm text-neutral-900 dark:text-white flex items-center gap-2">
            <Package className="h-5 w-5 text-emerald-600" />
            Kundalik Sanoqli Taomlar Kirimi
          </h3>

          <form onSubmit={handleKirimSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Taomni tanlang:
              </label>
              <ProductSearchSelect
                products={fixedProducts.length > 0 ? fixedProducts : products}
                value={kirimProductId}
                onChange={setKirimProductId}
                placeholder="-- Taomni tanlang yoki qidiring --"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Kirim miqdori (dona):
              </label>
              <input
                type="number"
                value={kirimQty}
                onChange={(e) => setKirimQty(Number(e.target.value))}
                min={1}
                className="w-full text-xs font-bold px-3.5 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 mt-1 outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Yetkazib beruvchi / Seh:
              </label>
              <input
                type="text"
                value={kirimSupplier}
                onChange={(e) => setKirimSupplier(e.target.value)}
                className="w-full text-xs font-bold px-3.5 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 mt-1 outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Izoh:
              </label>
              <input
                type="text"
                value={kirimNote}
                onChange={(e) => setKirimNote(e.target.value)}
                className="w-full text-xs font-bold px-3.5 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 mt-1 outline-none"
              />
            </div>

            <Button
              type="submit"
              disabled={isSubmittingKirim}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs py-3 mt-2 shadow-md"
            >
              {isSubmittingKirim ? "Qabul qilinmoqda..." : "Kirimni Qabul Qilish"}
            </Button>
          </form>
        </div>
      )}

      {/* TAB 4: STOP-LIST & DISH AVAILABILITY MANAGEMENT FOR CASHIER */}
      {activeTab === "STOPLIST" && (
        <div className="space-y-4 max-w-5xl mx-auto">
          {/* Header Summary & Filters */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-800 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-sm sm:text-base text-neutral-900 dark:text-white flex items-center gap-2">
                  <Ban className="h-5 w-5 text-red-600" />
                  <span>Taomlar Holati & Stop-List Boshqaruvi</span>
                </h3>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Tugagan taomlarni 1 bosishda to'xtatish. Mijozlarga menyuda ko'rinadi, lekin buyurtma qilib bo'lmaydi.
                </p>
              </div>

              {/* Status Counters */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Sotuvda: {products.length - inactiveProductsCount} ta
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs font-bold">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  Stop-listda: {inactiveProductsCount} ta
                </span>
              </div>
            </div>

            {/* Search + Filter Row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                <input
                  type="text"
                  value={stopListSearch}
                  onChange={(e) => setStopListSearch(e.target.value)}
                  placeholder="Taom yoki kategoriya nomini qidirish..."
                  className="w-full pl-10 pr-8 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {stopListSearch && (
                  <button
                    onClick={() => setStopListSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Status Filter Segment */}
              <div className="flex items-center bg-neutral-100 dark:bg-neutral-800 p-1 rounded-2xl gap-1 shrink-0 overflow-x-auto">
                {(
                  [
                    { id: "ALL", label: `Barchasi (${products.length})` },
                    { id: "INACTIVE", label: `🔴 Stop-list (${inactiveProductsCount})` },
                    { id: "ACTIVE", label: `🟢 Faol (${products.length - inactiveProductsCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStopListStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                      stopListStatusFilter === f.id
                        ? "bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs"
                        : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setStopListCategory("ALL")}
                className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 transition-all ${
                  stopListCategory === "ALL"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200"
                }`}
              >
                Barcha kategoriyalar
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setStopListCategory(c.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 transition-all ${
                    stopListCategory === c.id
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Dishes Grid */}
          {filteredStopListProducts.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-neutral-900 border border-dashed border-neutral-300 dark:border-neutral-800 space-y-2">
              <Package className="h-10 w-10 text-neutral-300 dark:text-neutral-600 mx-auto" />
              <p className="text-xs font-bold text-neutral-500">Hech qanday taom topilmadi</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredStopListProducts.map((p) => {
                const isInactive = p.isActive === false
                const isToggling = togglingProductId === p.id

                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-3xl border bg-white dark:bg-neutral-900 flex items-center justify-between gap-3 shadow-xs transition-all ${
                      isInactive
                        ? "border-red-200 dark:border-red-900/50 bg-red-50/20 dark:bg-red-950/10"
                        : "border-neutral-200/90 dark:border-neutral-800"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Image Thumbnail */}
                      <div className="relative h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-neutral-100 dark:bg-neutral-800 overflow-hidden shrink-0 border border-neutral-200/60 dark:border-neutral-700/60">
                        <img
                          src={getImageUrl(p.imageUrl)}
                          alt={p.name}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = "/logo.jpg"
                          }}
                          className={`h-full w-full object-cover ${isInactive ? "grayscale-[40%] opacity-75" : ""}`}
                        />
                        {isInactive && (
                          <div className="absolute inset-0 bg-red-600/30 flex items-center justify-center">
                            <Ban className="h-5 w-5 text-white drop-shadow-md" />
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-black text-xs sm:text-sm text-neutral-900 dark:text-white truncate">
                            {p.name}
                          </h4>
                          {p.category?.name && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-500 font-bold">
                              {p.category.name}
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline gap-1 text-xs">
                          <span className="font-black text-emerald-700 dark:text-emerald-400">
                            {p.price.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-neutral-400 font-semibold">so'm</span>
                          <span className="text-[10px] text-neutral-400">• {p.unitName || "pors"}</span>
                          {p.type === "FIXED_COUNT" && (
                            <span className="text-[10px] font-bold text-neutral-500 dark:text-neutral-400 ml-1">
                              (Qoldiq: {p.stockQuantity ?? 0})
                            </span>
                          )}
                        </div>

                        {/* Status Label */}
                        <div className="pt-0.5">
                          {isInactive ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-red-600 dark:text-red-400">
                              <span className="h-2 w-2 rounded-full bg-red-500" />
                              Stop-listda (Buyurtma qilib bo'lmaydi)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 dark:text-emerald-400">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              Sotuvda faol (Mijozlar buyurtma bera oladi)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Big 1-Tap Toggle Button */}
                    <div className="shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isToggling}
                        onClick={(e) => handleToggleProductActive(p.id, e)}
                        className={`rounded-2xl text-xs font-black h-10 px-3.5 gap-1.5 transition-all active:scale-95 shadow-xs ${
                          isInactive
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
                            : "bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isInactive ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>Faollashtirish</span>
                          </>
                        ) : (
                          <>
                            <Ban className="h-4 w-4 text-red-600" />
                            <span>Nofaol qilish</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* RECEIPT REVIEW MODAL */}
      {selectedReceiptOrder && (() => {
        const rawUrl = selectedReceiptOrder.receiptImageUrl || ""
        const receiptFullUrl = rawUrl ? getImageUrl(rawUrl) : ""
        const isPdf = rawUrl.toLowerCase().endsWith(".pdf") || rawUrl.toLowerCase().includes(".pdf")

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
            <div className="bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 max-w-lg w-full space-y-4 border border-neutral-200 dark:border-neutral-800 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-base text-neutral-900 dark:text-white">
                      To'lov Cheki #{selectedReceiptOrder.orderNumber}
                    </h3>
                    <Badge className="bg-amber-500 text-white font-bold text-[10px]">
                      Kutmoqda
                    </Badge>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {selectedReceiptOrder.customerName} • {selectedReceiptOrder.customerPhone} •{" "}
                    <b className="text-emerald-600 dark:text-emerald-400">
                      {(selectedReceiptOrder.totalAmount || 0).toLocaleString()} so'm
                    </b>
                  </p>
                </div>

                <button
                  onClick={() => {
                    const next = new URLSearchParams(searchParams)
                    next.delete("receipt")
                    setSearchParams(next)
                  }}
                  className="h-8 w-8 rounded-full bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 flex items-center justify-center transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Receipt Content Box */}
              <div className="space-y-2">
                {!receiptFullUrl ? (
                  <div className="h-56 w-full bg-neutral-100 dark:bg-neutral-800 rounded-2xl flex items-center justify-center text-neutral-400 text-xs">
                    Chek fayli topilmadi
                  </div>
                ) : isPdf ? (
                  /* PDF File View */
                  <div className="p-6 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700/80 text-center space-y-3">
                    <div className="h-16 w-16 mx-auto rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 flex items-center justify-center shadow-inner">
                      <FileText className="h-8 w-8" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-neutral-900 dark:text-white">
                        PDF Formatidagi Chek
                      </p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Mijoz to'lov chekini PDF hujjat shaklida yuklagan
                      </p>
                    </div>
                    <a
                      href={receiptFullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all active:scale-98"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>PDF Chekni Yangi Oynada Ochish</span>
                    </a>
                  </div>
                ) : (
                  /* Image View */
                  <div className="space-y-2">
                    <div className="relative max-h-80 min-h-56 w-full bg-neutral-100 dark:bg-neutral-800 rounded-2xl overflow-hidden flex items-center justify-center border border-neutral-200 dark:border-neutral-700 group">
                      <img
                        src={receiptFullUrl}
                        alt={`Chek #${selectedReceiptOrder.orderNumber}`}
                        className="max-h-80 w-full object-contain cursor-pointer hover:scale-[1.01] transition-transform"
                        onClick={() => window.open(receiptFullUrl, "_blank", "noopener,noreferrer")}
                        onError={(e) => {
                          console.error("Failed to load image from:", receiptFullUrl, e)
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-neutral-400 px-1">
                      <span>Kattalashtirish uchun rasm ustiga bosing</span>
                      <a
                        href={receiptFullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Alohida oynada ochish</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedReceiptOrder && handlePrintOrder(selectedReceiptOrder)}
                  className="w-full rounded-2xl text-xs font-bold border-neutral-300 dark:border-neutral-700 flex items-center justify-center gap-1.5 h-10 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                >
                  <Printer className="h-4 w-4 text-emerald-600" />
                  <span>Xprinter Chekini Chiqarish (80mm)</span>
                </Button>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      reviewReceiptMutation.mutate({
                        orderId: selectedReceiptOrder.id,
                        approved: false,
                      })
                    }
                    className="w-1/2 rounded-2xl text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/30 h-10"
                  >
                    Rad etish
                  </Button>
                  <Button
                    onClick={() =>
                      reviewReceiptMutation.mutate({
                        orderId: selectedReceiptOrder.id,
                        approved: true,
                      })
                    }
                    className="w-1/2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black shadow-md h-10"
                  >
                    Tasdiqlash
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* YANDEX CONFIRM MODAL */}
      {yandexConfirmOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 max-w-md w-full space-y-4 border border-neutral-200 dark:border-neutral-800 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base flex items-center gap-2 text-purple-600">
                <Car className="h-5 w-5" /> Yandex Taxi Chaqirish
              </h3>
              <button
                onClick={() => {
                  const next = new URLSearchParams(searchParams)
                  next.delete("yandex")
                  setSearchParams(next)
                }}
                className="h-8 w-8 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 space-y-1.5 text-xs">
              <p className="font-bold">Mijoz: {yandexConfirmOrder.customerName}</p>
              <p className="font-mono font-bold text-emerald-600">
                {yandexConfirmOrder.customerPhone}
              </p>
              <p className="text-neutral-500">Manzil: {yandexConfirmOrder.address}</p>
              <p className="text-purple-600 font-black">
                Taxminiy taksi haqi: ~{yandexConfirmOrder.deliveryFee?.toLocaleString()} so'm (Mijoz to'laydi)
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  const next = new URLSearchParams(searchParams)
                  next.delete("yandex")
                  setSearchParams(next)
                }}
                className="w-1/3 rounded-2xl text-xs"
              >
                Bekor qilish
              </Button>
              <Button
                onClick={handleConfirmYandexDispatch}
                disabled={isDispatchingYandex}
                className="w-2/3 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-black shadow-md"
              >
                {isDispatchingYandex ? "Chaqirilmoqda..." : "Tasdiqlash & Chaqirish"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* SOLIQ FISCAL RECEIPT MODAL (80mm & 58mm Thermal Printer) */}
      <SoliqReceiptModal
        isOpen={!!soliqPrintingOrder}
        order={soliqPrintingOrder}
        printerSettings={printerSettings}
        onUpdatePaperWidth={(width) => {
          setPrinterSettings((prev) => ({ ...prev, paperWidth: width }))
        }}
        onClose={() => setSoliqPrintingOrder(null)}
      />

      {/* XPRINTER SETTINGS MODAL */}
      <PrinterSettingsModal
        isOpen={printerSettingsOpen}
        onClose={() => setPrinterSettingsOpen(false)}
        onSettingsChanged={(newSettings) => setPrinterSettings(newSettings)}
        currentStatus={printerStatus}
        onRefreshStatus={refreshPrinterStatus}
      />
    </div>
  )
}
