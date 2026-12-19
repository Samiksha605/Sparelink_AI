import {
  MapPin,
  ChevronDown,
  UserRound,
  Package,
  Link2,
  Menu
} from "lucide-react";

export default function Navbar({ account, onLogin, onListPart, onSOS, onBuyerDashboard }) {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4">

        {/* Logo */}
        <a href="/" className="flex items-center gap-2">
          <div className="rounded-xl bg-blue-600 p-2.5 text-white">
            <Link2 size={26} />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Spare<span className="text-blue-600">Link</span>
            </h1>

            <p className="text-[10px] font-medium tracking-widest text-slate-500">
              FIND. CONNECT. RESTART.
            </p>
          </div>
        </a>

        {/* Location */}
        <div className="hidden items-center gap-2 border-l border-slate-200 pl-6 md:flex">
          <MapPin className="text-blue-600" size={23} />

          <div>
            <p className="text-xs text-slate-500">
              Your industrial area
            </p>

            <p className="flex items-center gap-1 text-sm font-bold">
              Hingna MIDC, Nagpur
              <ChevronDown size={15} />
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="hidden items-center gap-6 text-sm font-semibold lg:flex">

          <a href="#categories" className="hover:text-blue-600">
            Find Parts
          </a>

          <a href="#suppliers" className="hover:text-blue-600">
            Nearby Suppliers
          </a>

          <button
            type="button"
            onClick={onSOS}
            className="text-red-600 hover:text-red-700"
          >
            Emergency SOS
          </button>

        </nav>

        {/* Account actions */}
        <div className="flex items-center gap-3">
<button
  type="button"
  onClick={onBuyerDashboard}
  className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-100"
>
  My Requests
</button>

          <button
            type="button"
            onClick={onLogin}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-slate-50"
          >
            <UserRound size={18} />
            {account ? "Sign out" : "Login"}
          </button>

          <button
            type="button"
            onClick={onListPart}
            className="hidden items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 md:flex"
          >
            <Package size={18} />
            List a Part
          </button>

          <Menu className="lg:hidden" />

        </div>

      </div>
    </header>
  );
}