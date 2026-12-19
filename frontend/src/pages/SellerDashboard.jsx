import { useState } from "react";
import {
  Package,
  Boxes,
  AlertTriangle,
  Siren,
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowLeft,
  Factory,
  FileSpreadsheet
} from "lucide-react";

import PartForm from "../components/PartForm";
import BulkUploadModal from "../components/BulkUploadModal";

import {
  getInventory,
  saveInventory,
  getEmergencyRequests,
  getResponses,
  saveResponse
} from "../services/inventoryService";

import { getReservations, updateReservationStatus, reservationStatusLabels } from "../services/reservationService";

export default function SellerDashboard({ onBack }) {
  const [reservations, setReservations] = useState(getReservations);
  const [supplierNotes, setSupplierNotes] = useState({});
  const [parts, setParts] = useState(getInventory);
  const [requests] = useState(getEmergencyRequests);
  const [responses, setResponses] = useState(getResponses);
  const [tab, setTab] = useState("inventory");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");

  const totalStock = parts.reduce(
    (total, part) => total + Number(part.quantity), 0
  );

  const lowStock = parts.filter(part => part.quantity < 5).length;

  const filteredParts = parts.filter(part =>
    `${part.name} ${part.brand} ${part.partNumber}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const stats = [
    { label: "Listed Parts", value: parts.length,
      icon: Package, color: "bg-blue-100 text-blue-600" },
    { label: "Available Units", value: totalStock,
      icon: Boxes, color: "bg-green-100 text-green-600" },
    { label: "Low Stock", value: lowStock,
      icon: AlertTriangle, color: "bg-amber-100 text-amber-600" },
    { label: "Emergency Requests", value: requests.length,
      icon: Siren, color: "bg-red-100 text-red-600" }
  ];

  function addPart() {
    setEditing(null);
    setShowForm(true);
  }

  function editPart(part) {
    setEditing(part);
    setShowForm(true);
  }

  function handleSave(part) {
    const updated = editing
      ? parts.map(p => p.id === part.id ? part : p)
      : [...parts, part];

    saveInventory(updated);
    setParts(updated);
    setShowForm(false);
    setMessage(editing ? "Inventory updated." : "Spare part added.");
  }


  function handleBulkImport(importedParts) {
    const updated = [...parts, ...importedParts];
    saveInventory(updated);
    setParts(updated);
    setShowBulkUpload(false);
    setTab("inventory");
    setSearch("");
    setMessage(`${importedParts.length} spare parts imported successfully.`);
  }

  function deletePart(id) {
    if (!window.confirm("Delete this spare part?")) return;

    try {
      const updated = parts.filter(part => part.id !== id);
      saveInventory(updated);
      setParts(updated);
      setMessage("Spare part deleted.");
    } catch {
      setMessage("Unable to delete the spare part.");
    }
  }

  function respond(requestId, response) {
    try {
      setResponses(saveResponse(requestId, response));
      setMessage("Demo response saved locally.");
    } catch {
      setMessage("Unable to save response.");
    }
  }

  function respondToPartRequest(request, status) {
    try {
      const note = (supplierNotes[request.id] || "").trim();
      setReservations(updateReservationStatus(request.id, status,
        note || (status === "confirmed" ? "Stock confirmed in demo." : status === "rejected" ? "Stock unavailable." : undefined)));
      setMessage("Demo request updated successfully.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8">

      <button onClick={onBack}
        className="mb-6 flex items-center gap-2 text-sm font-semibold text-blue-600">
        <ArrowLeft size={18} /> Back to Marketplace
      </button>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-blue-100 p-4 text-blue-600">
            <Factory size={30} />
          </div>

          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">
              Seller Dashboard
            </h1>
            <p className="mt-1 text-slate-500">
              Manage your industrial inventory.
            </p>
          </div>
        </div>

<div className="flex flex-wrap gap-3">

  <button
    onClick={() => setShowBulkUpload(true)}
    className="flex items-center gap-2 rounded-xl border border-blue-600 bg-white px-5 py-3 font-semibold text-blue-600 hover:bg-blue-50"
  >
    <FileSpreadsheet size={20} />
    Bulk Upload
  </button>

  <button
    onClick={addPart}
    className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
  >
    <Plus size={20} />
    List a Part
  </button>

</div>

      </div>

      <p className="mt-6 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">
        Demo workspace — inventory and responses are saved
        in this browser. No real supplier account is connected.
      </p>

      {/* Dashboard statistics */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(stat => (
          <div key={stat.label}
            className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className={`inline-flex rounded-xl p-3 ${stat.color}`}>
              <stat.icon size={24} />
            </div>
            <p className="mt-4 text-sm text-slate-500">{stat.label}</p>
            <p className="mt-1 text-3xl font-extrabold">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-6 border-b border-slate-200">
        {[
          ["inventory", "My Inventory"],
          ["requests", "Emergency Requests"],
          ["reservations", `Part Requests (${reservations.filter(r => r.status === "pending").length})`]
        ].map(([value, label]) => (
          <button key={value}
            onClick={() => { setTab(value); setMessage(""); }}
            className={`border-b-2 px-2 pb-3 text-sm font-semibold ${
              tab === value
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {message && (
        <p role="status" className="mt-4 rounded-xl bg-slate-100 p-3 text-sm">
          {message}
        </p>
      )}

      {tab === "inventory" ? (
        <section className="mt-6">

          <div className="mb-5 flex max-w-md items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <Search size={20} className="text-slate-400" />
            <input value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search inventory..."
              className="w-full bg-transparent text-sm outline-none" />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  {["Spare Part", "Category", "Price",
                    "Stock", "Status", "Actions"].map(title => (
                    <th key={title} className="whitespace-nowrap p-4 font-semibold">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredParts.map(part => (
                  <tr key={part.id} className="border-t border-slate-100">

                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                          {part.image ? (
                            <img src={part.image} alt={part.name}
                              className="h-full w-full object-contain"
                              onError={e => { e.currentTarget.style.visibility = "hidden"; }} />
                          ) : <Package className="text-slate-400" />}
                        </div>
                        <div>
                          <p className="font-bold">{part.name}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {part.brand} · {part.partNumber}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="p-4 capitalize">{part.category}</td>

                    <td className="p-4 font-semibold">
                      ₹{Number(part.price).toLocaleString("en-IN")}
                    </td>

                    <td className="p-4">{part.quantity} units</td>

                    <td className="p-4">
                      <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                        part.quantity === 0
                          ? "bg-red-100 text-red-700"
                          : part.quantity < 5
                          ? "bg-amber-100 text-amber-700"
                          : "bg-green-100 text-green-700"
                      }`}>
                        {part.quantity === 0
                          ? "Out of stock"
                          : part.quantity < 5
                          ? "Low stock"
                          : "In stock"}
                      </span>
                    </td>

                    <td className="p-4">
                      <div className="flex gap-2">
                        <button onClick={() => editPart(part)}
                          aria-label={`Edit ${part.name}`}
                          className="rounded-lg bg-blue-50 p-2 text-blue-600">
                          <Pencil size={17} />
                        </button>

                        <button onClick={() => deletePart(part.id)}
                          aria-label={`Delete ${part.name}`}
                          className="rounded-lg bg-red-50 p-2 text-red-600">
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>

            {filteredParts.length === 0 && (
              <p className="p-10 text-center text-slate-500">
                No spare parts found.
              </p>
            )}
          </div>
        </section>
      ) : tab === "requests" ? (
        <section className="mt-6 space-y-4">

          <p className="text-sm text-slate-500">
            Local SOS drafts for demonstration only.
          </p>

          {requests.length === 0 && (
            <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">
              No emergency requests yet.
            </div>
          )}

          {requests.map(request => {
            const response = responses.find(
              r => r.requestId === request.id
            );

            return (
              <div key={request.id}
                className="rounded-2xl border border-slate-200 bg-white p-6">

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">{request.partName}</h3>
                    <p className="text-sm text-slate-500">
                      Model: {request.modelNumber || "Not specified"}
                    </p>
                  </div>

                  <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold uppercase text-red-700">
                    {request.urgency}
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p>Quantity: {request.quantity} units</p>
                  <p>Required within: {request.requiredWithin}</p>
                  <p>Location: {request.location}</p>
                  <p>Specifications: {request.specifications || "Not specified"}</p>
                </div>

                {response && (
                  <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-700">
                    Demo response: {response.message}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    onClick={() => respond(request.id, "May have stock — verification required")}
                    className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">
                    I May Have This Part
                  </button>

                  <button
                    onClick={() => respond(request.id, "Not available")}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">
                    Not Available
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="mt-6 space-y-4">
          <p className="text-sm text-slate-500">Demo part requests from this browser. Confirm physical stock before accepting; no real supplier account is connected.</p>
          {reservations.length === 0 && (
            <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">No part requests yet.</div>
          )}
          {reservations.map(request => (
            <article key={request.id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">{request.partName}</h3>
                  <p className="text-sm text-slate-500">{request.brand} · {request.partNumber}</p>
                  <p className="text-sm text-slate-500">{request.seller} · {request.location}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${request.status === "pending" ? "bg-amber-100 text-amber-800" : ["rejected", "cancelled"].includes(request.status) ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}>
                  {reservationStatusLabels[request.status] || request.status}
                </span>
              </div>
              <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                <p>Quantity: {request.quantity} units</p>
                <p>Estimated amount: ₹{Number(request.totalPrice).toLocaleString("en-IN")}</p>
                <p>Urgency: {({normal: "Within 24 hours", urgent: "Within 2 hours", critical: "Within 30 minutes"})[request.urgency] || request.urgency}</p>
                <p>Collection: {request.collection === "pickup" ? "Self Pickup" : "Supplier delivery requested"}</p>
                <p className="sm:col-span-2">Requirements: {request.notes || "None"}</p>
              </div>
              {request.supplierMessage && <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-700">Supplier response: {request.supplierMessage}</p>}
              {request.status === "pending" && (
                <div className="mt-5">
                  <label htmlFor={`supplier-note-${request.id}`} className="mb-2 block text-sm font-semibold">Supplier message (optional)</label>
                  <textarea id={`supplier-note-${request.id}`} rows={2} maxLength={500} value={supplierNotes[request.id] || ""} onChange={e => setSupplierNotes(previous => ({...previous, [request.id]: e.target.value}))} placeholder="Confirm stock or explain unavailability..." className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button onClick={() => respondToPartRequest(request, "confirmed")} className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">Confirm Stock</button>
                    <button onClick={() => respondToPartRequest(request, "rejected")} className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700">Reject Request</button>
                  </div>
                </div>
              )}
              {request.status === "confirmed" && <p className="mt-4 text-sm text-slate-500">Awaiting buyer reservation confirmation.</p>}
              {request.status === "reserved" && <button onClick={() => respondToPartRequest(request, "fulfilled")} className="mt-4 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">Mark as Fulfilled</button>}
            </article>
          ))}
        </section>
      )}

      {showForm && (
        <PartForm part={editing}
          onSave={handleSave}
          onClose={() => setShowForm(false)} />
      )}
{showBulkUpload && (
  <BulkUploadModal
    existingParts={parts}
    onImport={handleBulkImport}
    onClose={() => setShowBulkUpload(false)}
  />
)}
    </main>
  );
}