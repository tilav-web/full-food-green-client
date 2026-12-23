import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { apiClient } from "@/api/axios"
import { useAppStore } from "@/store/useAppStore"

const KEY = ["favorites"]

/** The signed-in customer's ❤️ dishes (product ids), with an optimistic toggle. */
export function useFavorites() {
  const accessToken = useAppStore((s) => s.accessToken)
  const queryClient = useQueryClient()

  const { data: ids = [] } = useQuery<string[]>({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get("/favorites")).data?.productIds || [],
    enabled: !!accessToken,
    staleTime: 5 * 60 * 1000,
  })

  const mutation = useMutation({
    mutationFn: async ({ productId, like }: { productId: string; like: boolean }) =>
      (like ? await apiClient.post(`/favorites/${productId}`) : await apiClient.delete(`/favorites/${productId}`)).data
        ?.productIds as string[],
    onMutate: async ({ productId, like }) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      const prev = queryClient.getQueryData<string[]>(KEY) || []
      queryClient.setQueryData<string[]>(KEY, like ? [productId, ...prev.filter((x) => x !== productId)] : prev.filter((x) => x !== productId))
      return { prev }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) queryClient.setQueryData(KEY, ctx.prev)
      toast.error("Sevimlilarni saqlab bo'lmadi")
    },
    onSuccess: (serverIds) => {
      if (Array.isArray(serverIds)) queryClient.setQueryData(KEY, serverIds)
    },
  })

  const isFavorite = (productId: string) => ids.includes(productId)

  const toggle = (productId: string) => {
    if (!accessToken) {
      toast.info("Sevimlilarga qo'shish uchun ilovani Telegram bot orqali oching")
      return
    }
    mutation.mutate({ productId, like: !isFavorite(productId) })
  }

  return { ids, isFavorite, toggle }
}
