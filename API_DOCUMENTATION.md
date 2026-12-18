# SpareLink Backend API Documentation

Base URL: `http://localhost:5000` (configurable via `PORT`).

All responses follow a consistent JSON shape:
- Success: `{ "success": true, ... }`
- Error: `{ "success": false, "message": "..." }` (plus optional `errors: []` for validation errors)

Authentication uses Bearer JWT (`HS256`):
`Authorization: Bearer <token>`

---

## Health & Root

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/` | Public | Basic API welcome status |
| `GET` | `/api/health` | Public | Health check reporting `database` state, `aiService` status (`configured` / `not_configured`), and `uptimeSeconds` |

---

## Auth (`/api/auth`)

| Method | Path | Auth | Request Body / Notes | Response |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | `{ fullName, email, password (>=8), phone, role ("Buyer"\|"Seller"), businessId? }` — prevents hijacking owned businesses | `201 { success, message, token, user }` |
| `POST` | `/api/auth/login` | Public (rate-limited) | `{ email, password }` | `200 { success, message, token, user }` |
| `GET` | `/api/auth/me` | Bearer | Returns active user profile without password | `200 { success, user }` |

---

## Businesses & Location Discovery (`/api/businesses`)

Supported `businessType`: `Factory`, `Supplier`, `Other`.
Supported `industrialArea`: `Hingna MIDC`, `Butibori MIDC`, `MIHAN`, `Kalmeshwar MIDC`.

| Method | Path | Auth | Description / Params | Response |
|---|---|---|---|---|
| `GET` | `/api/businesses/areas` | Public | Lists the 4 supported MIDC areas with reference hub `[longitude, latitude]` coordinates | `200 { success, count, areas }` |
| `GET` | `/api/businesses/discover` | Public | Query: `businessType` (default `Supplier`), `industrialArea`, `strictArea=true\|false`, `lat`, `lng`, `radiusKm` (1–500), `limit` (1–100). Ranks by `distanceKm` (Haversine) and uses GeoJSON `$geoWithin` when `radiusKm` is given. | `200 { success, origin, radiusKm, count, suppliers }` |
| `GET` | `/api/businesses/mine` | Bearer | Returns business owned by or linked to the logged-in user | `200 { success, business }` |
| `GET` | `/api/businesses` | Public | Query: `businessType`, `industrialArea`, `q`, `page`, `limit` | `200 { success, count, total, page, totalPages, businesses }` |
| `POST` | `/api/businesses` | Bearer | Body: `{ businessName, businessType, contactPerson, email, phone, address, industrialArea, location?, description?, gstNumber? }`. Links user's `businessId` and sets `ownerId`. | `201 { success, message, coordinatesSource, business }` |
| `GET` | `/api/businesses/:id` | Public | Public business profile | `200 { success, business }` |
| `PUT` | `/api/businesses/:id` | Bearer (owner) | Partial update of business fields | `200 { success, message, business }` |
| `DELETE` | `/api/businesses/:id` | Bearer (owner) | Soft-deactivates (`isActive: false`) | `200 { success, message }` |

---

## Inventory, Marketplace & Compatibility (`/api/parts`)

Supported `category`: `Industrial Sensors`, `Bearings`, `Electrical Components`, `Pneumatics`, `Belts & Pulleys`, `Seals & Gaskets`.

**10 Inductive Sensor Parameters (`sensorSpecs`):**
`sensorType`, `voltageRange`, `outputType`, `mountingDiameter`, `sensingDistance`, `switchingMode`, `mountingStyle`, `connectionType`, `ipRating`, `switchingFrequency`.

| Method | Path | Auth | Description / Params | Response |
|---|---|---|---|---|
| `GET` | `/api/parts` | Public | Marketplace listing (never exposes seller personal email/phone). Query: `q` / `search`, `category`, `brand`, `industrialArea`, `location`, `condition`, `minPrice`, `maxPrice`, `inStock` (default `true`), `verifiedOnly`, any of the 10 sensor spec keys, `sort` (`newest`\|`oldest`\|`price_asc`\|`price_desc`\|`quantity_desc`\|`name_asc`), `page`, `limit`. | `200 { success, count, spareParts, (total, page, limit, totalPages when paginated) }` |
| `GET` | `/api/parts/mine` | Seller | Seller's inventory. Optional query: `q`, `status` (`InStock`\|`LowStock`\|`OutOfStock`\|`Inactive`) | `200 { success, count, spareParts }` |
| `GET` | `/api/parts/:id` | Public | Single active spare part with virtual `availableQuantity` & `inventoryStatus` | `200 { success, sparePart }` |
| `POST` | `/api/parts` | Seller | Body: `{ name, brand, partNumber, category, price, quantity, location, businessId?, industrialArea?, coordinates?, image?, description?, unit?, condition?, lowStockThreshold?, specifications?, sensorSpecs? }` | `201 { success, message, sparePart }` |
| `PUT` | `/api/parts/:id` | Seller (owner) | Partial update; prevents reducing `quantity` below `reservedQuantity` (`409`) | `200 { success, message, sparePart }` |
| `DELETE` | `/api/parts/:id` | Seller (owner) | Soft-deactivates (`isActive: false`); blocked if active reservations exist (`409`) | `200 { success, message }` |
| `POST` | `/api/parts/:id/reactivate` | Seller (owner) | Reactivates listing (`isActive: true`) | `200 { success, message, sparePart }` |
| `POST` | `/api/parts/:id/image` | Seller (owner) | `multipart/form-data` field `image` (JPEG/PNG/WebP, magic-byte verified, SVG rejected) | `200 { success, message, image, sparePart }` |
| `POST` | `/api/parts/:id/verify-stock` | Seller (owner) | Body: `{ quantity? }`. Confirms physical stock, updates `stockVerifiedAt`, `stockVerifiedBy`, `verificationStatus` | `200 { success, message, sparePart }` |
| `POST` | `/api/parts/compatibility/check` | Public | Body: `{ requiredSpecs, candidateSpecs \| sparePartId }` | `200 { success, verdict ("Potential Match"\|"Verification Required"\|"Incompatible"), score, matched, mismatched, verificationNeeded, missing, summary }` |
| `POST` | `/api/parts/compatibility/match` | Public | Body: `{ requiredSpecs, category?, industrialArea?, includeIncompatible?, limit? }` | `200 { success, count, matches }` |

---

## Bulk Inventory Upload (`/api/parts/bulk-*`)

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `GET` | `/api/parts/bulk-template?format=csv\|xlsx` | Public | Downloads valid template containing all required columns + 10 sensor spec columns | File attachment |
| `POST` | `/api/parts/bulk-upload?mode=preview\|commit` | Seller | `multipart/form-data` field `file` (`.csv` or `.xlsx`, max 1000 rows). Detects invalid rows, in-file duplicates, and DB duplicates. `preview` validates without inserting; `commit` inserts only valid unique rows and logs result. | `200/201 { success, mode, format, importLogId, summary, preview?, errors }` |
| `GET` | `/api/parts/bulk-history` | Seller | Seller's past bulk import logs (max 25) | `200 { success, count, logs }` |

---

## Emergency SOS Procurement (`/api/sos`)

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `POST` | `/api/sos` | Buyer | Body: `{ title, partName, category, quantityNeeded, industrialArea, targetAreas?, brand?, partNumber?, description?, requiredSpecs?, urgency?, downtimeCostPerHour?, expiresInHours? }`. Notifies suppliers in target MIDC areas via DB + Socket.IO. | `201 { success, message, sosRequest }` |
| `GET` | `/api/sos` | Bearer | Buyers see own requests; Sellers see Open/Responded requests. Filter: `status`, `industrialArea`, `urgency`, `page`, `limit`. | `200 { success, count, total, page, totalPages, sosRequests }` |
| `GET` | `/api/sos/:id` | Bearer | Buyers (owner) see all responses; Sellers see only their own response. | `200 { success, sosRequest, responses }` |
| `POST` | `/api/sos/:id/cancel` | Buyer (owner) | Cancels Open/Responded SOS | `200 { success, message, sosRequest }` |
| `POST` | `/api/sos/:id/responses` | Seller | Body: `{ quotedPrice, availableQuantity, estimatedEtaMinutes, sparePartId?, physicalStockConfirmed?, notes? }`. Multiple suppliers can respond (upserts per supplier). Evaluates compatibility automatically if `sparePartId` & `requiredSpecs` exist. | `201/200 { success, message, response }` |
| `POST` | `/api/sos/:id/responses/:responseId/confirm-stock` | Seller (owner) | Body: `{ availableQuantity? }`. Explicitly confirms physical stock with timestamp & user ID. | `200 { success, message, response }` |
| `POST` | `/api/sos/:id/responses/:responseId/accept` | Buyer (owner) | Accepts chosen response, rejects other pending quotes, marks SOS `Fulfilled`, atomically reserves linked `sparePartId` stock when present. | `200 { success, message, transactionMode, sosRequest, reservation }` |

---

## Reservations (`/api/reservations`)

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `POST` | `/api/reservations` | Buyer | Body: `{ sparePartId, quantity, idempotencyKey?, ttlMinutes?, notes? }`. Uses MongoDB transactions with atomic `$expr` fallback to prevent overselling. Retrying with the same `idempotencyKey` returns existing reservation (`deduplicated: true`). | `201/200 { success, message, transactionMode, reservation }` |
| `GET` | `/api/reservations` | Bearer | Buyer sees own reservations; Seller sees reservations on their inventory. Optional `status`. | `200 { success, count, reservations }` |
| `GET` | `/api/reservations/:id` | Bearer (participant) | Reservation details | `200 { success, reservation }` |
| `POST` | `/api/reservations/:id/release` | Bearer (participant) | Atomically releases `Active` reservation and restores `availableQuantity` | `200 { success, message, transactionMode, reservation }` |

---

## Orders (`/api/orders`)

Allowed status transitions:
- `Pending` → `Confirmed` \| `Cancelled`
- `Confirmed` → `Preparing` \| `Dispatched` \| `Cancelled`
- `Preparing` → `Dispatched` \| `Cancelled`
- `Dispatched` → `Delivered`

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `POST` | `/api/orders` | Buyer | Body: `{ reservationId, deliveryAddress?, notes? }` OR `{ sparePartId, quantity, deliveryAddress?, notes? }`. Atomically holds/transfers stock. | `201 { success, message, transactionMode, order }` |
| `GET` | `/api/orders` | Bearer | Buyer/Seller orders. Optional `status`. | `200 { success, count, orders }` |
| `GET` | `/api/orders/:id` | Bearer (participant) | Order details | `200 { success, order }` |
| `PATCH` | `/api/orders/:id/status` | Bearer (Seller for fulfilment; Buyer/Seller for `Cancelled`) | Body: `{ status, note? }`. Deducts physical stock once on `Dispatched`/`Delivered`; restores stock idempotently on `Cancelled`. | `200 { success, message, transactionMode, order }` |

---

## Notifications (`/api/notifications`)

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `GET` | `/api/notifications` | Bearer | Query: `unreadOnly=true`, `page`, `limit` | `200 { success, count, total, unreadCount, page, totalPages, notifications }` |
| `PATCH` | `/api/notifications/read-all` | Bearer | Marks all notifications read for current user | `200 { success, message, updatedCount }` |
| `PATCH` | `/api/notifications/:id/read` | Bearer (recipient) | Marks single notification read | `200 { success, notification }` |

### Socket.IO Events
Connect with JWT via `auth: { token }` or `Authorization: Bearer <token>`.
Joined rooms automatically: `user:<userId>`, `role:<role>`, and `area:<industrialArea>` (when linked to a business).
- Server → Client:
  - `connected`: `{ userId, role }`
  - `notification:new`: persisted `Notification` object
  - `sos:created`: `{ sosRequestId, title, partName, industrialArea, urgency }`

---

## Downtime Calculator & AI/OCR Integration Contract

| Method | Path | Auth | Description | Response |
|---|---|---|---|---|
| `POST` | `/api/tools/downtime-calculator` | Public | Body: `{ downtimeHours \| downtimeMinutes, hourlyProductionLoss, idleLaborCostPerHour?, slaPenaltyPerHour?, estimatedScrapCost?, standardLeadTimeHours?, spareLinkLeadTimeHours?, emergencyPremiumCost? }` | `200 { success, inputs, breakdown, comparison, formulas }` |
| `GET` | `/api/ai/status` | Public | Reports whether `AI_SERVICE_URL` is configured and prints Member 3's contract | `200 { success, ai }` |
| `POST` | `/api/ai/identify` | Bearer | `multipart/form-data` field `image` (JPEG/PNG/WebP). Forwards image to Member 3's real AI service (`AI_SERVICE_URL + AI_IDENTIFY_PATH`) and matches returned specs against inventory. Returns `503` if unconfigured/unreachable (never fabricates results). | `200 { success, extraction, matchCount, matches }` |

### Expected Member 3 AI/OCR Service Response Contract
```json
{
  "partName": "string | null",
  "brand": "string | null",
  "partNumber": "string | null",
  "category": "string | null",
  "ocrText": "string",
  "confidence": 0.92,
  "sensorSpecs": {
    "sensorType": "Inductive",
    "voltageRange": "12-24V DC",
    "outputType": "NPN",
    "mountingDiameter": "M12",
    "sensingDistance": "4mm",
    "switchingMode": "NO",
    "mountingStyle": "Flush",
    "connectionType": "M12 Connector",
    "ipRating": "IP67",
    "switchingFrequency": "1000 Hz"
  }
}
```
