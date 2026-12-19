
import { useState } from "react";
import {
  X,
  Package,
  Clock,
  Truck,
  CheckCircle2,
  AlertTriangle
} from "lucide-react";

import {
  createReservation,
  getAvailableQuantity
} from "../services/reservationService";

export default function ReservationModal({
  part,
  onClose,
  onSuccess
}) {
  const [quantity, setQuantity] = useState("1");
  const [urgency, setUrgency] = useState("urgent");
  const [collection, setCollection] = useState("pickup");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const available = getAvailableQuantity(part);
  const numericQuantity = Number(quantity);

  const validQuantity =
    Number.isInteger(numericQuantity) &&
    numericQuantity >= 1 &&
    numericQuantity <= available;

  const totalPrice = validQuantity
    ? numericQuantity * Number(part.price)
    : 0;

  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      setBusy(true);
      const reservation = await createReservation(part, {
        idempotencyKey: requestId,
        quantity: numericQuantity,
        urgency,
        collection,
        notes
      });

      setSuccess(true);
      onSuccess?.(reservation);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request spare part"
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
            <Package size={26} />
          </div>

          <div className="flex-1">
            <h2 className="text-2xl font-extrabold text-slate-900">
              Request Spare Part
            </h2>
            <p className="text-sm text-slate-500">
              Request physical stock confirmation.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <X />
          </button>
        </div>

        {success ? (
          <div className="py-10 text-center">
            <CheckCircle2
              size={64}
              className="mx-auto text-green-600"
            />

            <h3 className="mt-4 text-2xl font-bold">
              Request Created!
            </h3>

            <p className="mt-3 text-slate-600">
              Stock held temporarily. Place an order before the hold expires.
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Track your request from My Requests.

            </p>

            <button
              onClick={onClose}
              className="mt-6 w-full rounded-xl bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>

            {/* Selected product */}

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-lg font-bold">
                {part.name}
              </h3>

              <p className="text-sm text-slate-500">
                {part.brand} · {part.partNumber}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Supplier: {part.seller}
              </p>

              <p className="text-sm text-slate-600">
                {part.location}
              </p>

              <div className="mt-3 flex items-center justify-between">
                <span className="text-xl font-bold text-blue-600">
                  ₹{Number(part.price).toLocaleString("en-IN")}
                </span>

                <span className="text-sm font-semibold text-green-700">
                  {available} units listed
                </span>
              </div>
            </div>

            {/* Quantity */}

            <div className="mt-5">
              <label
                htmlFor="reservation-quantity"
                className="mb-2 block font-semibold"
              >
                Required Quantity
              </label>

              <input
                id="reservation-quantity"
                type="number"
                min="1"
                max={available}
                step="1"
                required
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600"
              />

              {!validQuantity && (
                <p className="mt-2 text-sm text-red-600">
                  Enter a whole quantity between 1 and {available}.
                </p>
              )}
            </div>

            {/* Urgency */}

            <div className="mt-5">
              <label
                htmlFor="reservation-urgency"
                className="mb-2 flex items-center gap-2 font-semibold"
              >
                <Clock size={18} />
                Urgency Level
              </label>

              <select
                id="reservation-urgency"
                value={urgency}
                onChange={e => setUrgency(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3"
              >
                <option value="normal">
                  Normal — Within 24 hours
                </option>

                <option value="urgent">
                  Urgent — Within 2 hours
                </option>

                <option value="critical">
                  Critical — Within 30 minutes
                </option>
              </select>
            </div>

            {/* Collection */}

            <div className="mt-5">
              <label
                htmlFor="reservation-collection"
                className="mb-2 flex items-center gap-2 font-semibold"
              >
                <Truck size={18} />
                Collection Preference
              </label>

              <select
                id="reservation-collection"
                value={collection}
                onChange={e => setCollection(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3"
              >
                <option value="pickup">
                  Self Pickup
                </option>

                <option value="delivery">
                  Request Supplier Delivery
                </option>
              </select>
            </div>

            {/* Additional notes */}

            <div className="mt-5">
              <label
                htmlFor="reservation-notes"
                className="mb-2 block font-semibold"
              >
                Additional Requirements (Optional)
              </label>

              <textarea
                id="reservation-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Mention technical requirements or breakdown details..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3"
              />
            </div>

            {/* Estimated cost */}

            <div className="mt-5 flex items-center justify-between rounded-xl bg-blue-50 p-4">
              <span className="font-semibold text-blue-900">
                Estimated Part Cost
              </span>

              <span className="text-2xl font-extrabold text-blue-600">
                ₹{totalPrice.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle
                size={18}
                className="shrink-0"
              />

              <p>
                Price, physical stock, delivery charges and
                fulfilment time are subject to supplier
                confirmation. No payment is collected.
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !validQuantity}
              className="mt-5 w-full rounded-xl bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit Part Request
            </button>

            <p className="mt-3 text-center text-xs text-slate-500">
              Requires a buyer account.
            </p>

          </form>
        )}
      </div>
    </div>
  );
}
