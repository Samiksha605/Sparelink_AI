import { api } from "./api"

export const getAvailableQuantity = part => part.quantity

export async function createReservation(part, details) {
  const result = await api("/reservations", {
    sparePartId: part.id, quantity: details.quantity,
    idempotencyKey: details.idempotencyKey,
    notes: [details.urgency, details.collection, details.notes].filter(Boolean).join(" / ")
  })
  return result.reservation
}
