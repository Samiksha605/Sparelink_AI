import mockParts from "../data/mockParts";

const INVENTORY_KEY = "sparelink-seller-inventory";
const SOS_KEY = "sparelink-sos-drafts";
const RESPONSE_KEY = "sparelink-sos-responses";

function readStorage(key, fallback = []) {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : fallback;
}

export function getInventory() {
  return readStorage(INVENTORY_KEY, [
    mockParts[0],
    {
      ...mockParts[0],
      id: "demo-2",
      name: "Photoelectric Sensor",
      brand: "Demo Brand",
      partNumber: "DEMO-PE01",
      price: 1450,
      quantity: 20,
      image: "",
      specifications: {
        type: "Photoelectric",
        voltage: "24 V DC"
      }
    },
    {
      ...mockParts[0],
      id: "demo-3",
      name: "Pressure Sensor",
      brand: "Demo Brand",
      partNumber: "DEMO-PS01",
      price: 2200,
      quantity: 4,
      image: "",
      specifications: {
        type: "Pressure",
        range: "0–10 bar"
      }
    }
  ]);
}

export function saveInventory(parts) {
  localStorage.setItem(INVENTORY_KEY, JSON.stringify(parts));
  return parts;
}

export function getEmergencyRequests() {
  return readStorage(SOS_KEY);
}

export function getResponses() {
  return readStorage(RESPONSE_KEY);
}

export function saveResponse(requestId, message) {
  const responses = getResponses();

  const updated = [
    ...responses.filter(r => r.requestId !== requestId),
    {
      requestId,
      message,
      createdAt: new Date().toISOString()
    }
  ];

  localStorage.setItem(RESPONSE_KEY, JSON.stringify(updated));

  return updated;
}