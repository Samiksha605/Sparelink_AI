import {
  Link2,
  ArrowUpRight,
  Factory
} from "lucide-react";

export default function Footer() {
  return (
    <footer className="mt-12 bg-slate-900 text-slate-300">

      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4">

        <div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-blue-600 p-2 text-white">
              <Link2 size={24} />
            </div>

            <h2 className="text-2xl font-extrabold text-white">
              Spare<span className="text-blue-400">Link</span>
            </h2>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Connecting industrial inventories,
            reducing production downtime and
            helping factories restart faster.
          </p>

          <p className="mt-4 text-xs font-semibold tracking-widest text-blue-400">
            FIND. CONNECT. RESTART.
          </p>

        </div>

        <div>
          <h3 className="mb-4 font-bold text-white">
            Quick links
          </h3>

          <div className="space-y-3 text-sm">
            <a href="#categories" className="block hover:text-blue-400">
              Find Spare Parts
            </a>

            <a href="#suppliers" className="block hover:text-blue-400">
              Nearby Suppliers
            </a>

            <a href="#emergency" className="block hover:text-blue-400">
              Emergency SOS
            </a>
          </div>
        </div>

        <div>
          <h3 className="mb-4 font-bold text-white">
            Product categories
          </h3>

          <div className="space-y-3 text-sm">
            {[
              "Industrial Sensors",
              "Bearings",
              "Electrical Components",
              "Pneumatics",
              "Belts & Pulleys",
              "Seals & Gaskets"
            ].map((name) => (
              <a
                key={name}
                href="#categories"
                className="block hover:text-blue-400"
              >
                {name}
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-4 font-bold text-white">
            Built for industries
          </h3>

          <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-800 p-4">
            <Factory className="shrink-0 text-blue-400" />

            <p className="text-sm">
              A smarter local industrial
              inventory-sharing ecosystem.
            </p>
          </div>

          <a
            href="#products"
            className="mt-4 flex items-center gap-1 text-sm font-semibold text-blue-400"
          >
            Explore marketplace
            <ArrowUpRight size={16} />
          </a>
        </div>

      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-6 py-5 text-xs text-slate-500">

          <p>
            © {new Date().getFullYear()} SpareLink.
            All rights reserved.
          </p>

          <p>
            Hackathon prototype · Demonstration data
          </p>

        </div>
      </div>

    </footer>
  );
}