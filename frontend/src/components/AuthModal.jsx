import { useState } from "react";
import {
  X,
  Link2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Factory,
  ShoppingCart,
  UserRound,
  Phone,
  MapPin
} from "lucide-react";

export default function AuthModal({
  onClose,
  initialRole = "buyer",
  initialMode = "login"
}) {
  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState(initialRole);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    location: "",
    password: ""
  });

  const isRegister = mode === "register";

  function handleChange(e) {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
    setMessage("");
  }

  function changeMode(value) {
    setMode(value);
    setMessage("");
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (form.password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    setMessage(
      "Form validated successfully. Authentication API integration is pending."
    );
  }

  const inputClass =
    "w-full min-w-0 bg-transparent py-3 text-sm outline-none";

  const fieldClass =
    "flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isRegister ? "Registration" : "Login"}
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl">

        {/* Logo and close button */}
        <div className="flex items-center justify-between">

          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-blue-600 p-2.5 text-white">
              <Link2 size={25} />
            </div>

            <h2 className="text-2xl font-extrabold">
              Spare<span className="text-blue-600">Link</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication"
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <X size={23} />
          </button>

        </div>

        <h2 className="mt-6 text-3xl font-extrabold text-slate-900">
          {isRegister ? "Create your account" : "Welcome back"}
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          Connect with your industrial network.
        </p>

        {/* Login and register tabs */}
        <div className="mt-6 flex rounded-xl bg-slate-100 p-1">

          {["login", "register"].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => changeMode(item)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold capitalize transition ${
                mode === item
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {item}
            </button>
          ))}

        </div>

        {/* Role selection */}
        <p className="mb-3 mt-6 text-sm font-semibold">
          Continue as
        </p>

        <div className="grid grid-cols-2 gap-3">

          {[
            {
              value: "buyer",
              icon: ShoppingCart,
              title: "Buyer",
              description: "Find spare parts"
            },
            {
              value: "seller",
              icon: Factory,
              title: "Seller",
              description: "List inventory"
            }
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                setRole(item.value);
                setMessage("");
              }}
              aria-pressed={role === item.value}
              className={`flex flex-col items-center rounded-xl border p-4 transition ${
                role === item.value
                  ? "border-blue-600 bg-blue-50 text-blue-600"
                  : "border-slate-200 text-slate-500 hover:border-blue-300"
              }`}
            >
              <item.icon size={27} />

              <span className="mt-2 font-bold">
                {item.title}
              </span>

              <span className="mt-1 text-xs">
                {item.description}
              </span>
            </button>
          ))}

        </div>

        {/* Authentication form */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">

          {isRegister && (
            <>
              <div>
                <label htmlFor="auth-name" className="mb-2 block text-sm font-semibold">
                  Full name
                </label>

                <div className={fieldClass}>
                  <UserRound size={19} className="text-slate-400" />

                  <input
                    id="auth-name"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Enter your full name"
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-company" className="mb-2 block text-sm font-semibold">
                  Company / Factory name
                </label>

                <div className={fieldClass}>
                  <Factory size={19} className="text-slate-400" />

                  <input
                    id="auth-company"
                    name="company"
                    value={form.company}
                    onChange={handleChange}
                    placeholder="Your company name"
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-phone" className="mb-2 block text-sm font-semibold">
                  Phone number
                </label>

                <div className={fieldClass}>
                  <Phone size={19} className="text-slate-400" />

                  <input
                    id="auth-phone"
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="10-digit mobile number"
                    pattern="[0-9]{10}"
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-location" className="mb-2 block text-sm font-semibold">
                  Industrial area
                </label>

                <div className={fieldClass}>
                  <MapPin size={19} className="text-slate-400" />

                  <select
                    id="auth-location"
                    name="location"
                    value={form.location}
                    onChange={handleChange}
                    required
                    className={inputClass}
                  >
                    <option value="">Select your location</option>
                    <option value="Hingna MIDC">Hingna MIDC</option>
                    <option value="Butibori MIDC">Butibori MIDC</option>
                    <option value="MIHAN">MIHAN</option>
                    <option value="Kalmeshwar MIDC">Kalmeshwar MIDC</option>
                    <option value="Other">Other industrial area</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Email */}
          <div>
            <label htmlFor="auth-email" className="mb-2 block text-sm font-semibold">
              Email address
            </label>

            <div className={fieldClass}>
              <Mail size={19} className="text-slate-400" />

              <input
                id="auth-email"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="you@company.com"
                autoComplete="email"
                required
                className={inputClass}
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label htmlFor="auth-password" className="mb-2 block text-sm font-semibold">
              Password
            </label>

            <div className={fieldClass}>
              <Lock size={19} className="text-slate-400" />

              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Minimum 8 characters"
                autoComplete={
                  isRegister ? "new-password" : "current-password"
                }
                minLength={8}
                required
                className={inputClass}
              />

              <button
                type="button"
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
                onClick={() => setShowPassword(!showPassword)}
                className="text-slate-400 hover:text-blue-600"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {message && (
            <p
              role="status"
              className="rounded-xl bg-blue-50 p-3 text-sm text-blue-700"
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-blue-600 py-3.5 font-bold text-white transition hover:bg-blue-700"
          >
            {isRegister ? "Create Account" : "Login to SpareLink"}
          </button>

        </form>

        <p className="mt-5 text-center text-sm text-slate-500">
          {isRegister
            ? "Already have an account? "
            : "New to SpareLink? "}

          <button
            type="button"
            onClick={() => changeMode(isRegister ? "login" : "register")}
            className="font-semibold text-blue-600 hover:underline"
          >
            {isRegister ? "Login" : "Register now"}
          </button>
        </p>

      </div>
    </div>
  );
}