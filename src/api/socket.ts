import { io, Socket } from "socket.io-client"

const getSocketUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || "https://api.full-food.hotel-familyhouse.uz/api"
  return apiUrl.replace(/\/api\/?$/, "")
}

export const socket: Socket = io(getSocketUrl(), {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  transports: ["websocket", "polling"],
})

/**
 * Joins a staff room (join_admin / join_cashier) with the current access token and
 * re-joins after every reconnect (rooms are lost when the socket reconnects).
 * Returns a cleanup function.
 */
export const joinStaffRoom = (event: "join_admin" | "join_cashier") => {
  const join = () => socket.emit(event, { token: localStorage.getItem("fullfood_access_token") })
  join()
  socket.on("connect", join)
  return () => {
    socket.off("connect", join)
  }
}
