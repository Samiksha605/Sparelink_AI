import { useState } from "react";
import { Siren, X, CheckCircle2 } from "lucide-react";

export default function SOSModal({ onClose, initialPart = "" }) {
  const [form, setForm] = useState({ partName: initialPart, modelNumber: "", specifications: "", quantity: 1, requiredWithin: "1 hour", location: "Hingna MIDC, Nagpur", urgency: "critical" });
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  const change = (e) => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100";
  function submit(e) {
    e.preventDefault();
    if (!form.partName.trim()) { setError("Enter the required part name."); return; }
    const request = { ...form, partName: form.partName.trim(), quantity: Number(form.quantity), id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: "draft" };
    try {
      const previous = JSON.parse(localStorage.getItem("sparelink-sos-drafts") || "[]");
      localStorage.setItem("sparelink-sos-drafts", JSON.stringify([...previous, request]));
      setSaved(request);
      setError("");
    } catch { setError("Unable to save the draft in this browser. Please try again."); }
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="Emergency SOS" className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-red-100 p-3 text-red-600"><Siren /></div>
          <div className="flex-1"><h2 className="text-2xl font-extrabold">Emergency SOS</h2><p className="text-sm text-slate-500">Find critical spare parts faster.</p></div>
          <button type="button" aria-label="Close SOS" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X /></button>
        </div>
        {saved ? <div className="mt-6 space-y-4 rounded-xl bg-green-50 p-5 text-green-800">
          <CheckCircle2 /><h3 className="font-bold">Emergency request draft saved</h3>
          <p>{saved.partName} · {saved.quantity} unit(s)</p><p className="text-sm">Saved on this browser only. No suppliers have been notified. Backend integration is pending.</p>
          <button onClick={onClose} className="rounded-lg bg-green-700 px-4 py-2 text-white">Done</button>
        </div> : <form onSubmit={submit} className="mt-5 space-y-4">
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Production stopped? Prepare an urgent request for nearby factories and suppliers.</p>
          <label className="block text-sm font-semibold">Required spare part *<input className={field} name="partName" value={form.partName} onChange={change} required placeholder="e.g. Inductive proximity sensor" /></label>
          <label className="block text-sm font-semibold">Model number<input className={field} name="modelNumber" value={form.modelNumber} onChange={change} placeholder="e.g. E2E-X5ME1" /></label>
          <label className="block text-sm font-semibold">Technical specifications<textarea className={field} name="specifications" value={form.specifications} onChange={change} rows={3} placeholder="Voltage, output type, dimensions..." /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">Quantity *<input className={field} type="number" min="1" step="1" required name="quantity" value={form.quantity} onChange={change} /></label>
            <label className="text-sm font-semibold">Required within<select className={field} name="requiredWithin" value={form.requiredWithin} onChange={change}>{["30 minutes", "1 hour", "2 hours", "4 hours", "24 hours"].map(t => <option key={t}>{t}</option>)}</select></label>
          </div>
          <label className="block text-sm font-semibold">Industrial area<select className={field} name="location" value={form.location} onChange={change}>{["Hingna MIDC, Nagpur", "Butibori MIDC", "MIHAN", "Kalmeshwar MIDC"].map(t => <option key={t}>{t}</option>)}</select></label>
          <fieldset><legend className="mb-2 text-sm font-semibold">Urgency level</legend><div className="grid grid-cols-3 gap-2">{["normal", "urgent", "critical"].map(t => <button key={t} type="button" aria-pressed={form.urgency === t} onClick={() => setForm(prev => ({...prev, urgency: t}))} className={`rounded-xl border p-2 text-sm font-semibold capitalize ${form.urgency === t ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200"}`}>{t}</button>)}</div></fieldset>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 font-bold text-white hover:bg-red-700"><Siren size={20} /> Save Emergency Request Draft</button>
          <p className="text-center text-xs text-slate-500">Demo mode · Supplier broadcast requires backend integration.</p>
        </form>}
      </div>
    </div>
  );
}
