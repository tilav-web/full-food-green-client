import React from "react"
import { Heart } from "lucide-react"
import { useFavorites } from "@/hooks/useFavorites"

interface FavoriteButtonProps {
  productId: string
  className?: string
  size?: "sm" | "md"
}

/** ❤️ toggle for a dish. Stops the click so the card underneath doesn't open. */
export const FavoriteButton: React.FC<FavoriteButtonProps> = ({ productId, className = "", size = "sm" }) => {
  const { isFavorite, toggle } = useFavorites()
  const liked = isFavorite(productId)
  const box = size === "md" ? "h-10 w-10" : "h-8 w-8"
  const icon = size === "md" ? "h-5 w-5" : "h-4 w-4"

  return (
    <button
      type="button"
      aria-label={liked ? "Sevimlilardan olib tashlash" : "Sevimlilarga qo'shish"}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation()
        const hf = (window as any).Telegram?.WebApp?.HapticFeedback
        if (liked) hf?.impactOccurred?.("light")
        else hf?.notificationOccurred?.("success")
        toggle(productId)
      }}
      className={`${box} rounded-full flex items-center justify-center backdrop-blur-md shadow-md active:scale-90 transition-all ${
        liked ? "bg-white text-rose-500" : "bg-black/45 text-white hover:bg-black/60"
      } ${className}`}
    >
      <Heart className={`${icon} ${liked ? "fill-rose-500" : ""}`} />
    </button>
  )
}
