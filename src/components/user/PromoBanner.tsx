import React, { useState, useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/api/axios"
import { getImageUrl } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import type { Banner } from "@/types"

interface PromoBannerProps {
  onSelectTab?: (tab: "MENU" | "ORDERS") => void
}

export const PromoBanner: React.FC<PromoBannerProps> = ({ onSelectTab }) => {
  const navigate = useNavigate()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const touchStartX = useRef<number | null>(null)

  // Fetch dynamic banners from backend
  const { data: dbBanners = [], isLoading } = useQuery<Banner[]>({
    queryKey: ["banners"],
    queryFn: async () => (await apiClient.get("/banners?active=true")).data,
  })

  const banners = dbBanners

  // Auto-Slide Timer: Clean, regular slide without any flickering/fade
  useEffect(() => {
    if (banners.length <= 1 || isPaused) return

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % banners.length)
    }, 4500)

    return () => clearInterval(timer)
  }, [banners.length, isPaused])

  const handleBannerClick = (banner: Banner) => {
    // 1. External / Sponsor Ad Link
    if (banner.actionType === "LINK" && banner.actionTarget) {
      const url = banner.actionTarget.trim()
      if (
        url.startsWith("http://") ||
        url.startsWith("https://") ||
        url.startsWith("tg://") ||
        url.startsWith("//")
      ) {
        if ((window as any).Telegram?.WebApp?.openLink && (url.startsWith("http://") || url.startsWith("https://"))) {
          ;(window as any).Telegram.WebApp.openLink(url)
        } else {
          window.open(url, "_blank", "noopener,noreferrer")
        }
      } else {
        navigate(url)
      }
      return
    }

    // 2. Category link
    if (banner.actionType === "CATEGORY" && banner.actionTarget) {
      navigate(`/menu?category=${banner.actionTarget}`)
      return
    }

    // Main menu
    if (banner.actionType === "MENU") {
      navigate("/menu")
      return
    }

    // 3. Constructor
    if (banner.actionType === "CONSTRUCTOR") {
      navigate("/constructor")
      return
    }

    // 4. Specific dish
    if (banner.actionType === "DISH" && banner.actionTarget) {
      navigate(`/dish/${banner.actionTarget}`)
      return
    }

    // 5. Default: Open dedicated Promotion Landing Page
    const targetSlug = banner.slug || banner.id
    navigate(`/promo/${targetSlug}`)
    if (onSelectTab) onSelectTab("MENU")
  }

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % banners.length)
  }

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + banners.length) % banners.length)
  }

  // Touch Swipe Handlers for Mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true)
    touchStartX.current = e.touches[0].clientX
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    setIsPaused(false)
    if (touchStartX.current === null) return
    const touchEndX = e.changedTouches[0].clientX
    const diff = touchStartX.current - touchEndX
    if (diff > 40) {
      handleNext()
    } else if (diff < -40) {
      handlePrev()
    }
    touchStartX.current = null
  }

  if (isLoading) {
    return <Skeleton className="w-full aspect-[2/1] rounded-3xl" />
  }

  if (banners.length === 0) return null

  return (
    <div
      className="relative w-full overflow-hidden select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="w-full overflow-hidden rounded-3xl">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: `translateX(-${currentIndex * 100}%)`,
            willChange: "transform",
          }}
        >
          {banners.map((banner, idx) => {
            const bannerImage = banner.imageUrl || banner.items?.[0]?.imageUrl
            return (
              <button
                key={banner.id || idx}
                type="button"
                aria-label={banner.title}
                className="w-full flex-shrink-0 block cursor-pointer"
                onClick={() => handleBannerClick(banner)}
              >
                {bannerImage ? (
                  <img
                    src={getImageUrl(bannerImage)}
                    alt={banner.title}
                    draggable={false}
                    className="w-full aspect-[2/1] object-cover rounded-3xl bg-neutral-100 dark:bg-neutral-800"
                  />
                ) : (
                  // Rasmsiz eski bannerlar uchun oddiy zaxira ko'rinish
                  <div className="w-full aspect-[2/1] rounded-3xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center px-6">
                    <span className="text-base sm:text-xl font-black text-neutral-800 dark:text-neutral-100 text-center line-clamp-2">
                      {banner.title}
                    </span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Slide Navigation Pagination Dots */}
      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-2.5 pb-1">
          {banners.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setCurrentIndex(idx)
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                currentIndex === idx
                  ? "w-6 bg-emerald-600 dark:bg-emerald-400"
                  : "w-2 bg-neutral-300 dark:bg-neutral-700 hover:bg-neutral-400"
              }`}
              title={`Slayd ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
