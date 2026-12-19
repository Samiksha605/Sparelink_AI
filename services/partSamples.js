// Public IDs are stable across platforms. Only these files may be served.
const samples = [
  ["bearing", "Ball bearing", "bearing.png", "bearing"],
  ["sensor", "Proximity sensor", "Screenshot 2026-12-19 120354.png", "sensor"],
  ["valve", "Solenoid valve", "Screenshot 2026-12-19 121639.png", "solenoid valve"],
  ["seal", "Oil seal", "Screenshot 2026-12-19 121650.png", "oil seal"],
  ["belt", "Timing belt", "Screenshot 2026-12-19 121657.png", "timing belt"],
  ["motor", "Electric motor", "Electric motor.webp", "motor"],
  ["gear", "Gear", "gear.webp", "gear"],
  ["pulley", "Pulley", "pulley.webp", "pulley"]
].map(([id,label,file,term])=>({id,label,file,term,url:"/api/ai/samples/"+id}));

// CLIP labels are free text, whereas SparePart.category is a fixed enum.
// Use only part names for candidate searches, never treat these as SKU matches.
function inventoryTerm(label) {
  const normalized = String(label || "").trim().toLowerCase();
  if (normalized === "toothed timing belt") return "timing belt";
  if (normalized === "toothed gear wheel") return "gear";
  if (normalized === "pneumatic solenoid valve") return "solenoid valve";
  if (normalized === "inductive proximity sensor") return "proximity sensor";
  if (normalized === "belt pulley") return "pulley";
  if (normalized.endsWith(" bearing")) return "bearing";
  return normalized.replace(/^(industrial |electric )/, "");
}
module.exports = { samples, inventoryTerm };
