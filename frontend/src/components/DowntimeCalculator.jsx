
import { useState } from "react";
import {
  Calculator,
  Clock,
  TrendingUp
} from "lucide-react";

export default function DowntimeCalculator({ partPrice = 0 }) {
  const [hourlyLoss, setHourlyLoss] = useState(20000);
  const [traditionalHours, setTraditionalHours] = useState(8);
  const [localHours, setLocalHours] = useState(0.5);
  const [traditionalPrice, setTraditionalPrice] = useState(partPrice);
  const [localPrice, setLocalPrice] = useState(partPrice);

  const traditionalCost =
    hourlyLoss * traditionalHours + traditionalPrice;

  const localCost =
    hourlyLoss * localHours + localPrice;

  const savings = traditionalCost - localCost;
  const timeSaved = traditionalHours - localHours;

  const formatMoney = value =>
    "₹" + value.toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  const field =
    "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500";

  const fields = [
    {
      label: "Production loss per hour (₹)",
      value: hourlyLoss,
      setter: setHourlyLoss
    },
    {
      label: "Traditional wait (hours)",
      value: traditionalHours,
      setter: setTraditionalHours
    },
    {
      label: "Local sourcing wait (hours)",
      value: localHours,
      setter: setLocalHours
    },
    {
      label: "Traditional part price (₹)",
      value: traditionalPrice,
      setter: setTraditionalPrice
    },
    {
      label: "Local part price (₹)",
      value: localPrice,
      setter: setLocalPrice
    }
  ];

  return (
    <section className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/50 p-5">

      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
          <Calculator size={22} />
        </div>

        <div>
          <h3 className="font-extrabold text-slate-900">
            Downtime Impact Calculator
          </h3>

          <p className="text-xs text-slate-500">
            Estimate your potential production savings.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {fields.map(item => (
          <label
            key={item.label}
            className="block text-xs font-semibold text-slate-700"
          >
            {item.label}

            <input
              type="number"
              min="0"
              step="any"
              value={item.value}
              onChange={e =>
                item.setter(
                  Math.max(0, Number(e.target.value) || 0)
                )
              }
              className={field}
            />
          </label>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            Traditional total cost
          </p>

          <p className="mt-2 text-xl font-extrabold text-slate-900">
            {formatMoney(traditionalCost)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            Local sourcing total cost
          </p>

          <p className="mt-2 text-xl font-extrabold text-slate-900">
            {formatMoney(localCost)}
          </p>
        </div>

      </div>

      <div className={`mt-4 rounded-xl p-4 ${
        savings >= 0
          ? "bg-green-100 text-green-800"
          : "bg-red-100 text-red-800"
      }`}>

        <div className="flex items-center gap-2">
          <TrendingUp size={20} />

          <p className="text-sm font-semibold">
            {savings >= 0
              ? "Estimated net savings"
              : "Estimated additional cost"}
          </p>
        </div>

        <p className="mt-2 text-3xl font-extrabold">
          {formatMoney(Math.abs(savings))}
        </p>

      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-blue-100 p-4 text-blue-800">
        <Clock size={20} />

        <p className="text-sm font-semibold">
          {Math.abs(timeSaved).toFixed(1)} hours
          {timeSaved >= 0
            ? " of potential downtime avoided"
            : " of additional downtime"}
        </p>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Illustrative estimates based on user-entered
        costs and sourcing times. Actual savings depend
        on confirmed availability, delivery, installation
        and production restart times. Additional costs
        are not included.
      </p>

    </section>
  );
}
