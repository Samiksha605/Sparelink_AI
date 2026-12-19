import { useState, useEffect } from "react";
import { ShoppingCart, ArrowLeft, Siren, Clock, MessageSquare, Package, MapPin, Plus, CheckCircle2, XCircle } from "lucide-react";
import { getEmergencyRequests, getResponses } from "../services/inventoryService";
import { getReservations, updateReservationStatus, reservationStatusLabels } from "../services/reservationService";

const money = value => Number(value).toLocaleString("en-IN");
const urgencyLabels = { normal: "Within 24 hours", urgent: "Within 2 hours", critical: "Within 30 minutes" };
const statusColors = { pending: "bg-amber-100 text-amber-700", confirmed: "bg-blue-100 text-blue-700", reserved: "bg-purple-100 text-purple-700", fulfilled: "bg-green-100 text-green-700", rejected: "bg-red-100 text-red-700", cancelled: "bg-slate-100 text-slate-600" };

export default function BuyerDashboard({ onBack, onSOS }) {
  const [requests, setRequests] = useState(getEmergencyRequests);
  const [responses, setResponses] = useState(getResponses);
  const [reservations, setReservations] = useState(getReservations);
  const [tab, setTab] = useState("emergency");
  const [filter, setFilter] = useState("all");
  const [reservationFilter, setReservationFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    function refresh() {
      setRequests(getEmergencyRequests());
      setResponses(getResponses());
      setReservations(getReservations());
    }
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  function changeStatus(id, status) {
    if (status === "cancelled" && !window.confirm("Cancel this part request?")) return;
    setError("");
    setMessage("");
    try {
      setReservations(updateReservationStatus(id, status));
      setMessage(status === "reserved" ? "Reservation confirmed in demo workspace." : "Request cancelled successfully.");
    } catch (err) {
      setError(err.message);
    }
  }

  const responded = requests.filter(request => responses.some(r => r.requestId === request.id)).length;
  const stats = [
    { label: "My Requests", value: requests.length, icon: Package, color: "bg-blue-100 text-blue-600" },
    { label: "Awaiting Response", value: requests.length - responded, icon: Clock, color: "bg-amber-100 text-amber-600" },
    { label: "Responses Received", value: responded, icon: MessageSquare, color: "bg-green-100 text-green-600" },
    { label: "Part Reservations", value: reservations.length, icon: ShoppingCart, color: "bg-purple-100 text-purple-600" }
  ];
  const filteredRequests = requests.filter(request => {
    const hasResponse = responses.some(r => r.requestId === request.id);
    return filter === "pending" ? !hasResponse : filter === "responded" ? hasResponse : true;
  });
  const filteredReservations = reservations.filter(r => reservationFilter === "all" || r.status === reservationFilter);

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-blue-600"><ArrowLeft size={18} /> Back to Marketplace</button>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-blue-100 p-4 text-blue-600"><ShoppingCart size={30} /></div>
          <div><h1 className="text-3xl font-extrabold text-slate-900">Buyer Dashboard</h1><p className="mt-1 text-slate-500">Manage your industrial procurement.</p></div>
        </div>
        <button onClick={() => onSOS()} className="flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"><Plus size={20} /> New Emergency Request</button>
      </div>
      <p className="mt-6 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">Demo workspace — requests, reservations and supplier responses are stored in this browser. No real supplier account is connected.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(stat => <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5"><div className={`inline-flex rounded-xl p-3 ${stat.color}`}><stat.icon size={24} /></div><p className="mt-4 text-sm text-slate-500">{stat.label}</p><p className="mt-1 text-3xl font-extrabold">{stat.value}</p></div>)}
      </div>
      <div className="mt-8 flex flex-wrap gap-5 border-b border-slate-200">
        {[["emergency", `Emergency Requests (${requests.length})`], ["reservations", `Part Reservations (${reservations.length})`]].map(([value, label]) => <button key={value} onClick={() => { setTab(value); setMessage(""); setError(""); }} className={`border-b-2 px-2 py-4 text-sm font-bold ${tab === value ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500"}`}>{label}</button>)}
      </div>
      {tab === "emergency" ? <section>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="text-2xl font-extrabold">My Emergency Requests</h2><p className="mt-1 text-sm text-slate-500">Track your requests and supplier responses.</p></div>
          <select aria-label="Filter emergency requests" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"><option value="all">All Requests</option><option value="pending">Awaiting Response</option><option value="responded">Responded</option></select>
        </div>
        <div className="mt-6 space-y-4">
          {filteredRequests.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><Package size={42} className="mx-auto text-slate-300" /><h3 className="mt-4 font-bold">No requests found</h3><p className="mt-2 text-sm text-slate-500">Your matching emergency requests will appear here.</p></div>}
          {filteredRequests.map(request => {
            const response = responses.find(r => r.requestId === request.id);
            return <div key={request.id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><div className="rounded-xl bg-red-50 p-3 text-red-600"><Siren size={24} /></div><div><h3 className="text-lg font-bold">{request.partName}</h3><p className="text-sm text-slate-500">Model: {request.modelNumber || "Not specified"}</p></div></div><span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${request.urgency === "critical" ? "bg-red-100 text-red-700" : request.urgency === "urgent" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-700"}`}>{request.urgency}</span></div>
              <div className="mt-5 grid gap-4 text-sm text-slate-600 sm:grid-cols-3"><div className="flex items-center gap-2"><Package size={17} />{request.quantity} units</div><div className="flex items-center gap-2"><Clock size={17} />Within {request.requiredWithin}</div><div className="flex items-center gap-2"><MapPin size={17} />{request.location}</div></div>
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm"><p className="font-semibold">Technical Specifications</p><p className="mt-1 text-slate-600">{request.specifications || "Not specified"}</p></div>
              <div className="mt-5 border-t border-slate-100 pt-5">{response ? <div className="rounded-xl bg-blue-50 p-4 text-blue-800"><div className="flex items-center gap-2 font-bold"><MessageSquare size={20} />Supplier Response Received</div><p className="mt-2 text-sm">{response.message}</p><p className="mt-3 text-xs">Demo response. Verify physical stock and technical compatibility before procurement.</p></div> : <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-700"><Clock size={18} />Awaiting supplier response in demo workspace.</div>}</div>
              <p className="mt-4 text-xs text-slate-400">Created: {new Date(request.createdAt).toLocaleString("en-IN")}</p>
            </div>;
          })}
        </div>
      </section> : <section>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-2xl font-extrabold">My Part Reservations</h2><p className="mt-1 text-sm text-slate-500">Confirm stock requests and track collection.</p></div><select aria-label="Filter reservations" value={reservationFilter} onChange={e => setReservationFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"><option value="all">All Reservations</option>{Object.entries(reservationStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        {message && <p role="status" className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
        <div className="mt-6 space-y-4">
          {filteredReservations.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><Package size={42} className="mx-auto text-slate-300" /><h3 className="mt-4 font-bold">No reservations found</h3><p className="mt-2 text-sm text-slate-500">Part requests from the marketplace will appear here.</p></div>}
          {filteredReservations.map(r => <article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold">{r.partName}</h3><p className="text-sm text-slate-500">{r.brand} · {r.partNumber}</p><p className="mt-1 text-sm text-slate-500">{r.seller} · {r.location}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusColors[r.status] || "bg-slate-100 text-slate-600"}`}>{reservationStatusLabels[r.status] || r.status}</span></div>
            <div className="mt-5 grid gap-3 text-sm text-slate-600 sm:grid-cols-2"><p>Quantity: {r.quantity} units</p><p>Estimated amount: ₹{money(r.totalPrice)}</p><p>Urgency: {urgencyLabels[r.urgency] || r.urgency}</p><p>Collection: {r.collection === "delivery" ? "Supplier delivery requested" : "Self Pickup"}</p></div>
            {r.notes && <p className="mt-3 text-sm text-slate-600">Requirements: {r.notes}</p>}
            {r.supplierMessage && <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800"><p className="font-bold">Supplier response</p><p className="mt-1">{r.supplierMessage}</p></div>}
            <p className="mt-4 text-sm text-slate-500">{({pending: "Awaiting demo supplier confirmation.", confirmed: "Stock confirmed in demo. You can now reserve the requested quantity.", reserved: "Quantity reserved locally. Awaiting collection or delivery and supplier fulfilment.", fulfilled: "Request marked fulfilled by the demo supplier.", rejected: "Supplier rejected this request.", cancelled: "This request has been cancelled."})[r.status]}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {r.status === "confirmed" && <button onClick={() => changeStatus(r.id, "reserved")} className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"><CheckCircle2 size={18} /> Confirm Reservation</button>}
              {["pending", "confirmed", "reserved"].includes(r.status) && <button onClick={() => changeStatus(r.id, "cancelled")} className="flex items-center gap-2 rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"><XCircle size={18} /> Cancel Request</button>}
            </div>
            <p className="mt-4 text-xs text-slate-400">Created: {new Date(r.createdAt).toLocaleString("en-IN")}</p>
          </article>)}
        </div>
        <p className="mt-5 text-xs text-slate-500">Demo reservations are not real stock holds. Verify technical compatibility and physical stock before procurement.</p>
      </section>}
    </main>
  );
}
