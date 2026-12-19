import categories from "../data/categories"

export async function api(path, body, method = body ? "POST" : "GET") {
  const token = sessionStorage.getItem("token")
  const upload = body instanceof FormData
  const response = await fetch("/api" + path, {
    method,
    headers: {
      ...(token && {Authorization: "Bearer " + token}),
      ...(body && !upload && {"Content-Type": "application/json"})
    },
    body: upload ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(25000)
  })
  if (response.status === 401 && token === sessionStorage.getItem("token") && token) {
    window.dispatchEvent(new Event("expired"))
  }
  const result = await response.json().catch(() => { throw Error("API unavailable") })
  if (!response.ok || result.success === false) throw Error(result.message || "Request failed")
  return result
}

export function normalize(p) {
  const category = categories.find(c => c.name === p.category)
  const specs = {...p.specifications}
  const aliases = {sensorType:"type", voltageRange:"voltage", mountingDiameter:"diameter",
    switchingMode:"switching", mountingStyle:"mounting", connectionType:"connection"}
  for (const [key,value] of Object.entries(p.sensorSpecs || {})) {
    if (value) specs[aliases[key] || key] = value
  }
  return {...p, id:p._id, seller:p.businessId?.businessName || p.sellerId?.fullName || "Supplier",
    category:category?.slug, specifications:specs, image:p.image || category?.image,
    originalImage:p.image || "", physical:p.quantity,
    quantity:p.availableQuantity ?? Math.max(0,p.quantity - (p.reservedQuantity || 0))}
}
