import { useQuery } from "@tanstack/react-query"
import { apiClient } from "@/api/axios"

export interface OrderingStatus {
  isOpen: boolean
  reason: "OPEN" | "MANUAL" | "HOURS"
  message: string
  workHoursEnabled: boolean
  workStart: string
  workEnd: string
}

export const ORDERING_STATUS_KEY = ["orderingStatus"]

/** Whether online orders are accepted right now (admin switch + working hours) */
export const useOrderingStatus = () =>
  useQuery<OrderingStatus>({
    queryKey: ORDERING_STATUS_KEY,
    queryFn: async () => (await apiClient.get("/settings/ordering-status")).data,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  })
