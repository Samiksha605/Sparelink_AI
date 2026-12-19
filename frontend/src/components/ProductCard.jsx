import { MapPin, Package, ArrowUpRight } from "lucide-react";

export default function ProductCard({ product, onSelect }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-300 hover:border-blue-200 hover:shadow-lg">

      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-slate-50">
        <Package size={55} className="text-slate-300" />

        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className="absolute inset-0 h-full w-full object-contain p-5 transition duration-300 group-hover:scale-105"
        />

        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
          <MapPin size={13} className="text-blue-600" />
          {product.distance != null
            ? `${product.distance} km away`
            : "Distance unavailable"}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">

        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
          {product.brand}
        </p>

        <h3 className="mt-1 text-base font-bold text-slate-900">
          {product.name}
        </h3>

        <p className="mt-1 text-xs text-slate-500">
          Model: {product.partNumber}
        </p>

        <div className="mt-3 space-y-1">
          {Object.entries(product.specifications || {})
            .slice(0, 2)
            .map(([key, value]) => (
              <p key={key} className="text-xs text-slate-500">
                {key.replace(/([A-Z])/g, " $1")}: {value}
              </p>
            ))}
        </div>

        <div className="mt-3 flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              product.quantity > 0
                ? "bg-green-500"
                : "bg-red-500"
            }`}
          />

          <span
            className={`text-xs font-semibold ${
              product.quantity > 0
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {product.quantity > 0
              ? `${product.quantity} units available`
              : "Out of stock"}
          </span>
        </div>

        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="truncate text-xs font-medium text-slate-700">
            {product.seller}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            {product.location}
          </p>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">

          <div>
            <p className="text-xl font-extrabold text-slate-900">
              ₹{Number(product.price).toLocaleString("en-IN")}
            </p>

            <p className="text-[10px] text-slate-400">
              Per unit
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="flex items-center gap-1 rounded-lg border border-blue-600 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-600 transition hover:bg-blue-600 hover:text-white"
          >
            View details
            <ArrowUpRight size={14} />
          </button>

        </div>

      </div>
    </article>
  );
}