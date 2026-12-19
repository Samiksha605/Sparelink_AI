import { useState } from "react";
import { X, PackagePlus } from "lucide-react";

const categories = [
  ["sensors", "Industrial Sensors"],
  ["bearings", "Bearings"],
  ["electrical", "Electrical Components"],
  ["pneumatics", "Pneumatics"],
  ["belts", "Belts & Pulleys"],
  ["seals", "Seals & Gaskets"]
];

export default function PartForm({ part, onSave, onClose }) {
  const [busy,setBusy] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: part?.name || "",
    brand: part?.brand || "",
    partNumber: part?.partNumber || "",
    category: part?.category || "sensors",
    price: part?.price ?? "",
    quantity: part?.quantity ?? "",
    location: part?.location || "Hingna MIDC, Nagpur",
    image: part?.image || "",
    specifications: Object.entries(part?.specifications || {})
      .map(([key, value]) => `${key}: ${value}`)
      .join("\n")
  });

  const field =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  function change(e) {
    setForm(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
    setError("");
  }

  async function submit(e) {
    e.preventDefault();

    const specifications = {};

    for (const line of form.specifications.split("\n")) {
      if (!line.trim()) continue;

      const separator = line.indexOf(":");

      if (separator < 1 || !line.slice(separator + 1).trim()) {
        setError("Enter specifications as Name: Value, one per line.");
        return;
      }

      specifications[line.slice(0, separator).trim()] =
        line.slice(separator + 1).trim();
    }

    if (!form.name.trim() || !form.partNumber.trim() ||
        !form.brand.trim()) {
      setError("Please complete all required fields.");
      return;
    }

    try {
      setBusy(true);
      await onSave({
        ...form,
        name: form.name.trim(),
        partNumber: form.partNumber.trim(),
        id: part?.id ?? crypto.randomUUID(),
        price: Number(form.price),
        quantity: Number(form.quantity),
        distance: part?.distance ?? null,
        specifications
      });
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage spare part"
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">

        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
            <PackagePlus />
          </div>

          <div className="flex-1">
            <h2 className="text-2xl font-extrabold">
              {part ? "Edit Spare Part" : "List a Spare Part"}
            </h2>
            <p className="text-sm text-slate-500">
              Manage your industrial inventory.
            </p>
          </div>

          <button onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">

          <label className="block text-sm font-semibold">
            Part name *
            <input
              name="name"
              value={form.name}
              onChange={change}
              required
              placeholder="Inductive Proximity Sensor"
              className={field}
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="text-sm font-semibold">
              Brand *
              <input name="brand" value={form.brand}
                onChange={change} required className={field} />
            </label>

            <label className="text-sm font-semibold">
              Model number *
              <input name="partNumber" value={form.partNumber}
                onChange={change} required className={field} />
            </label>
          </div>

          <label className="block text-sm font-semibold">
            Category
            <select name="category" value={form.category}
              onChange={change} className={field}>
              {categories.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="text-sm font-semibold">
              Price per unit (₹) *
              <input type="number" min="0" step="0.01"
                name="price" value={form.price}
                onChange={change} required className={field} />
            </label>

            <label className="text-sm font-semibold">
              Available quantity *
              <input type="number" min="0" step="1"
                name="quantity" value={form.quantity}
                onChange={change} required className={field} />
            </label>
          </div>

          <label className="block text-sm font-semibold">
            Technical specifications
            <textarea
              name="specifications"
              value={form.specifications}
              onChange={change}
              rows={4}
              placeholder={"type: Inductive\nvoltage: 10–30 V DC\noutput: PNP\nsensingDistance: 5 mm"}
              className={field}
            />
            <span className="text-xs font-normal text-slate-500">
              Enter one specification per line as Name: Value.
            </span>
          </label>



          <label className="block text-sm font-semibold">
            Industrial area
            <select name="location" value={form.location}
              onChange={change} className={field}>
              {["Hingna MIDC, Nagpur", "Butibori MIDC, Nagpur",
                "MIHAN", "Kalmeshwar MIDC", "Nagpur"].map(area => (
                <option key={area}>{area}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-semibold">
            Product image path or URL
            <input name="image" value={form.image}
              onChange={change}
              placeholder="/images/proximity-sensor.jpg"
              className={field} />
          </label>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button disabled={busy} type="submit"
            className="w-full rounded-xl bg-blue-600 py-3.5 font-bold text-white hover:bg-blue-700">
            {part ? "Save Changes" : "Add to Inventory"}
          </button>

        </form>
      </div>
    </div>
  );
}