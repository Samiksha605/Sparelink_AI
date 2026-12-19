
const criticalFields = [
  "type",
  "voltage",
  "outputType",
  "diameter",
  "sensingDistance",
  "switching",
  "mounting",
  "connection",
  "ipRating",
  "switchingFrequency"
];

const fieldLabels = {
  type: "Sensor type",
  voltage: "Voltage range",
  outputType: "Output type",
  diameter: "Mounting diameter",
  sensingDistance: "Sensing distance",
  switching: "Switching mode",
  mounting: "Mounting style",
  connection: "Connection type",
  ipRating: "IP rating",
  switchingFrequency: "Switching frequency"
};
function voltageMatches(required, available) {
  const parse = value =>
    String(value)
      .toLowerCase()
      .match(/(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\s*v\s*dc\b/);

  const r = parse(required);
  const a = parse(available);

  if (!r || !a) {
    return normalize(required) === normalize(available);
  }

  return Number(a[1]) <= Number(r[1]) &&
         Number(a[2]) >= Number(r[2]);
}
function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, "")
    .trim();
}

export function findCompatibleParts(reference, inventory) {
  if (
    !reference ||
    reference.category !== "sensors" ||
    normalize(reference.specifications?.type) !== "inductive"
  ) {
    return [];
  }

  const results = inventory
    .filter(
      part =>
        part.id !== reference.id &&
        part.category === "sensors" &&
        normalize(part.specifications?.type) === "inductive"
    )
    .map(part => {
      const matched = [];
      const mismatched = [];
      const missing = [];

      criticalFields.forEach(field => {
        const required = reference.specifications?.[field];
        const available = part.specifications?.[field];

        if (!normalize(required) || !normalize(available)) {
          missing.push(fieldLabels[field]);
        } else if (
  field === "voltage"
    ? voltageMatches(required, available)
    : normalize(required) === normalize(available)
) {
          matched.push(fieldLabels[field]);
        } else {
          mismatched.push(
            `${fieldLabels[field]}: required ${required}, found ${available}`
          );
        }
      });

      let status = "potential";

      if (mismatched.length > 0) {
        status = "incompatible";
      } else if (missing.length > 0) {
        status = "verification";
      }

      return {
        ...part,
        status,
        matched,
        mismatched,
        missing
      };
    });

  const priority = {
    potential: 0,
    verification: 1,
    incompatible: 2
  };

  return results.sort(
    (a, b) =>
      priority[a.status] - priority[b.status] ||
      (a.distance ?? Infinity) - (b.distance ?? Infinity)
  );
}
