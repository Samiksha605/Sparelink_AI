import { api } from "../services/api"
import { useState } from "react";
import { createWorker } from "tesseract.js";
import {
  ArrowRight,
  Camera,
  Siren,
  MapPin,
  Package,
  Factory,
  Search,
  X,
  UploadCloud,
  CheckCircle2,
  Zap,
  Settings,
  SlidersHorizontal
} from "lucide-react";

import SearchBar from "../components/SearchBar";
import CategoryCard from "../components/CategoryCard";
import ProductCard from "../components/ProductCard";
import DowntimeCalculator from "../components/DowntimeCalculator";
import ReservationModal from "../components/ReservationModal";
import { getAvailableQuantity } from "../services/reservationService";

import categories from "../data/categories";
import { findCompatibleParts } from "../utils/compatibility";

export default function Home({ onSOS, parts, refresh, canReserve, login }) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("distance");
  const [selection, setSelectedProduct] = useState(null);
  const selectedProduct = parts.find(p => p.id === selection?.id);
  const [reservationPart, setReservationPart] = useState(null);
  const [showImageSearch, setShowImageSearch] = useState(false);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [scanDone, setScanDone] = useState(false);

  const normalizeLabel = value => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const labelText = normalizeLabel(extractedText);
  const labelMatches = parts.filter(part => {
    const model = normalizeLabel(part.partNumber);
    return model.length >= 4 && labelText.includes(model);
  });

  const [prediction, predict] = useState("")
  async function identify(){
    setScanning(true)
    setImageError("")
    setScanProgress("Classifying image...")
    try {
      const form=new FormData()
      form.append("image",await (await fetch(uploadedImage)).blob(),"part.jpg")
      const {extraction}=await api("/ai/identify",form)
      predict(extraction.identifiedPart || extraction.partNumber || "No label returned")
    } catch(e){setImageError(e.message)}
    finally{setScanning(false)}
  }
  async function scanImage() {
    if (!uploadedImage || scanning) return;
    setScanning(true);
    setImageError("");
    setExtractedText("");
    setScanDone(false);
    setScanProgress("Loading OCR engine...");
    let worker;
    try {
      worker = await createWorker("eng", 1, {
        logger: message => {
          if (message.status === "recognizing text") {
            setScanProgress(`Reading label... ${Math.round(message.progress * 100)}%`);
          }
        }
      });
      const { data } = await worker.recognize(uploadedImage);
      setExtractedText(data.text.trim());
      setScanDone(true);
      if (!data.text.trim()) setImageError("No readable text found. Try a clearer label photo or enter the model manually.");
    } catch {
      setImageError("OCR could not complete. Check your internet connection and try again, or enter the model manually.");
      setScanDone(true);
    } finally {
      try { if (worker) await worker.terminate(); } finally { setScanning(false); }
    }
  }


  const compatibleParts = selectedProduct
  ? findCompatibleParts(selectedProduct, parts)
  : [];
  const filteredProducts = parts
    .filter((product) => {
      const searchableText = [
        product.name,
        product.brand,
        product.partNumber,
        product.category,
        ...Object.values(product.specifications || {})
      ].join(" ").toLowerCase();

      const matchesSearch = query
        .toLowerCase()
        .split(/\s+/)
        .every((word) => searchableText.includes(word));

      const matchesCategory =
        selectedCategory === "all" ||
        product.category === selectedCategory;

      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === "price-low") return a.price - b.price;
      if (sortBy === "price-high") return b.price - a.price;
      if (sortBy === "stock") return b.quantity - a.quantity;
      return (a.distance ?? Infinity) - (b.distance ?? Infinity);
    });

  function scrollToProducts() {
    document
      .getElementById("products")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function handleSearch(value) {
    setQuery(value);
    setSelectedCategory("all");
    scrollToProducts();
  }

  function handleCategory(category) {
    setSelectedCategory(category);
    setQuery("");
    scrollToProducts();
  }

  function handleImageUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (scanning) return;

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("Please select a JPEG, PNG or WEBP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be smaller than 5 MB.");
      return;
    }

    setImageError("");
    setExtractedText("");
    setScanDone(false);
    setUploadedImage(null);

    const reader = new FileReader();

    predict("")
    reader.onload = () => setUploadedImage(reader.result);
    reader.onerror = () => setImageError("Unable to read the image.");
    reader.readAsDataURL(file);
  }

  const suppliers = [
    ...new Map(
      parts.map((part) => [part.seller, part])
    ).values()
  ].sort((a, b) => a.distance - b.distance);

  return (
    <main className="mx-auto max-w-7xl space-y-10 px-4 py-6 md:px-6">

      {/* Demo indicator */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Industrial spare parts marketplace</span>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700">
          marketplace inventory
        </span>
      </div>

      {/* Search bar */}
      <SearchBar
        onSearch={handleSearch}
        onImageSearch={() => setShowImageSearch(true)}
      />

      {/* Hero banner */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-7 py-12 text-white md:px-12 md:py-16">

        <div className="pointer-events-none absolute -right-20 -top-24 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />

        <div className="relative grid items-center gap-8 md:grid-cols-2">

          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-xs font-semibold tracking-wider text-blue-300">
              <Zap size={14} />
              INDUSTRIAL QUICK COMMERCE
            </span>

            <h1 className="mt-6 text-4xl font-extrabold leading-tight md:text-5xl lg:text-6xl">
              The right spare part.
              <span className="mt-2 block text-blue-400">
                At the right time.
              </span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
              Discover industrial spare parts from nearby
              factories and suppliers. Reduce downtime
              and keep your production moving.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">

              <button
                onClick={() => handleCategory("all")}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 font-semibold transition hover:bg-blue-500"
              >
                Explore Spare Parts
                <ArrowRight size={19} />
              </button>

              <button type="button" onClick={() => onSOS()}
                className="flex items-center gap-2 rounded-xl border border-slate-600 px-6 py-3.5 font-semibold transition hover:bg-slate-800"
              >
                <Siren size={19} />
                Emergency SOS
              </button>

            </div>
          </div>

          <div className="relative hidden min-h-64 items-center justify-center md:flex">

            <div className="absolute h-64 w-64 rounded-full border border-blue-400/20" />
            <div className="absolute h-80 w-80 rounded-full border border-blue-400/10" />

            <Settings
              size={210}
              strokeWidth={0.8}
              className="text-blue-400/70"
            />

            <img
              src="/images/hero-parts.png"
              alt="Industrial spare parts"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="absolute inset-0 h-full w-full object-contain"
            />

            <div className="absolute bottom-0 right-0 rounded-xl border border-slate-600 bg-slate-800 p-4 shadow-xl">
              <div className="flex items-center gap-3">
                <Factory className="text-blue-400" />
                <div>
                  <p className="text-sm font-bold">
                    Connected industries
                  </p>
                  <p className="text-xs text-slate-400">
                    Local inventory network
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Quick action cards */}
      <section className="grid gap-4 md:grid-cols-2">

        <button
          onClick={() => setShowImageSearch(true)}
          className="group flex items-center gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-6 text-left transition hover:border-blue-300"
        >
          <div className="rounded-xl bg-blue-600 p-4 text-white">
            <Camera size={28} />
          </div>

          <div className="flex-1">
            <h2 className="text-xl font-bold text-slate-900">
              AI Part Finder
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Don't know the part name? Upload a photo.
            </p>
          </div>

          <ArrowRight className="text-blue-600 transition group-hover:translate-x-1" />
        </button>

        <button type="button" onClick={() => onSOS()}
          className="group flex items-center gap-4 rounded-2xl border border-red-100 bg-red-50 p-6 transition hover:border-red-300"
        >
          <div className="rounded-xl bg-red-600 p-4 text-white">
            <Siren size={28} />
          </div>

          <div className="flex-1">
            <h2 className="text-xl font-bold text-slate-900">
              Emergency SOS
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Production stopped? Find help faster.
            </p>
          </div>

          <ArrowRight className="text-red-600 transition group-hover:translate-x-1" />
        </button>

      </section>

      {/* Categories */}
      <section id="categories" className="scroll-mt-28">

        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Shop by category
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Explore essential industrial spare parts.
            </p>
          </div>

          <button
            onClick={() => handleCategory("all")}
            className="text-sm font-semibold text-blue-600 hover:underline"
          >
            View all
          </button>
        </div>

        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              onSelect={handleCategory}
            />
          ))}
        </div>

      </section>

      {/* Product listings */}
      <section id="products" className="scroll-mt-28">

        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">

          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {query
                ? `Search results for "${query}"`
                : selectedCategory === "all"
                ? "Available near you"
                : categories.find(
                    (category) => category.slug === selectedCategory
                  )?.name}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {filteredProducts.length} spare parts found
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">

            <SlidersHorizontal
              size={17}
              className="text-slate-500"
            />

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-sm font-medium outline-none"
            >
              <option value="distance">Nearest first</option>
              <option value="price-low">Price: Low to high</option>
              <option value="price-high">Price: High to low</option>
              <option value="stock">Available quantity</option>
            </select>

          </div>
        </div>

        {/* Category filters */}
        <div className="mb-6 flex flex-wrap gap-2">

          {[{ slug: "all", name: "All Parts" }, ...categories].map(
            (category) => (
              <button
                key={category.slug}
                onClick={() => handleCategory(category.slug)}
                className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  selectedCategory === category.slug
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-400"
                }`}
              >
                {category.name}
              </button>
            )
          )}

        </div>

        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={setSelectedProduct}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">

            <Search
              size={48}
              className="mx-auto text-slate-300"
            />

            <h3 className="mt-4 text-xl font-bold">
              No matching parts found
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Try another search or raise an emergency request.
            </p>

            <button
              onClick={() => handleCategory("all")}
              className="mt-5 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white"
            >
              Browse all parts
            </button>
            <button type="button" onClick={() => onSOS(query)} className="ml-3 mt-5 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white">Raise Emergency SOS</button>

          </div>
        )}

      </section>

      {/* Nearby suppliers */}
      <section id="suppliers" className="scroll-mt-28">

        <h2 className="text-2xl font-extrabold text-slate-900">
          Nearby suppliers
        </h2>

        <p className="mb-6 mt-1 text-sm text-slate-500">
          Discover industrial inventory around your area.
        </p>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

          {suppliers.slice(0, 3).map((supplier) => (
            <article
              key={supplier.seller}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-start gap-3">

                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Factory size={25} />
                </div>

                <div>
                  <h3 className="font-bold text-slate-900">
                    {supplier.seller}
                  </h3>

                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin size={13} />
                    {supplier.location}
                  </p>
                </div>

              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <span className="text-sm font-semibold text-blue-600">
                  {supplier.distance != null && supplier.distance + " km away"}
                </span>

                <span className="text-xs text-slate-500">
                  Supplier
                </span>
              </div>

            </article>
          ))}

        </div>
      </section>

      {/* How it works */}
      <section className="rounded-3xl border border-slate-200 bg-white p-8">

        <h2 className="text-center text-2xl font-extrabold">
          How SpareLink works
        </h2>

        <p className="mt-2 text-center text-sm text-slate-500">
          From machine breakdown to spare-part discovery.
        </p>

        <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">

          {[
            {
              icon: Search,
              title: "Find your part",
              text: "Search by name, model number or photograph."
            },
            {
              icon: Package,
              title: "Match inventory",
              text: "Discover available parts and compare specifications."
            },
            {
              icon: MapPin,
              title: "Connect locally",
              text: "Find nearby suppliers and confirm availability."
            },
            {
              icon: CheckCircle2,
              title: "Restart production",
              text: "Arrange procurement after technical verification."
            }
          ].map((step, index) => (
            <div key={step.title} className="text-center">

              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">

                <step.icon size={28} />

                <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                  {index + 1}
                </span>

              </div>

              <h3 className="mt-4 font-bold">
                {step.title}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                {step.text}
              </p>

            </div>
          ))}

        </div>
      </section>

      {/* Emergency banner */}
      <section
        id="emergency"
        className="scroll-mt-28 rounded-3xl bg-red-600 p-8 text-white md:p-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-6">

          <div>
            <span className="flex items-center gap-2 text-xs font-semibold tracking-widest text-red-100">
              <Siren size={17} />
              EMERGENCY PROCUREMENT
            </span>

            <h2 className="mt-3 text-3xl font-extrabold">
              Production stopped?
            </h2>

            <p className="mt-2 max-w-lg text-red-100">
              Can't find the required spare part?
              SpareLink will help connect your urgent
              requirement with nearby industrial suppliers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSOS()}
            className="flex items-center gap-2 rounded-xl bg-white px-6 py-4 font-bold text-red-600 disabled:cursor-not-allowed"
          >
            Raise Emergency SOS
            <ArrowRight size={20} />
          </button>

        </div>
      </section>

      {/* Product details modal */}
      {selectedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product details"
          className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl">

            <div className="flex items-start justify-between gap-4">

              <div>
                <p className="text-xs font-bold uppercase text-blue-600">
                  {selectedProduct.brand}
                </p>

                <h2 className="mt-1 text-2xl font-extrabold">
                  {selectedProduct.name}
                </h2>
              </div>

              <button
                aria-label="Close product details"
                onClick={() => setSelectedProduct(null)}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X />
              </button>

            </div>

            <p className="mt-2 text-sm text-slate-500">
              Model: {selectedProduct.partNumber}
            </p>

            <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 p-4">

              <p className="text-3xl font-extrabold">
                ₹{selectedProduct.price.toLocaleString("en-IN")}
              </p>

              <p className="text-sm font-semibold text-green-600">
                {getAvailableQuantity(selectedProduct)} units available
              </p>

            </div>

            <h3 className="mb-3 mt-6 font-bold">
              Technical specifications
            </h3>

            {Object.entries(
              selectedProduct.specifications || {}
            ).map(([key, value]) => (
              <div
                key={key}
                className="flex justify-between gap-4 border-b border-slate-100 py-3 text-sm"
              >
                <span className="capitalize text-slate-500">
                  {key.replace(/([A-Z])/g, " $1")}
                </span>

                <span className="font-semibold">
                  {value}
                </span>
              </div>
            ))}
<DowntimeCalculator
  key={selectedProduct.id}
  partPrice={selectedProduct.price}
/>
{compatibleParts.length > 0 && (
  <section className="mt-6 border-t border-slate-200 pt-6">

    <div className="flex items-center gap-2">
      <Settings size={22} className="text-blue-600" />
      <h3 className="text-lg font-extrabold">
        Smart Compatibility Matching
      </h3>
    </div>

    <p className="mt-2 text-xs text-slate-500">
      Alternative sensors ranked by specification
      matching and proximity.
    </p>

    <div className="mt-4 space-y-3">
      {compatibleParts.map(part => (
        <div
          key={part.id}
          className="rounded-xl border border-slate-200 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">

            <p className="text-sm font-bold">
              {part.brand}
            </p>

            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
              part.status === "potential"
                ? "bg-green-100 text-green-700"
                : part.status === "verification"
                ? "bg-amber-100 text-amber-700"
                : "bg-red-100 text-red-700"
            }`}>
              {part.status === "potential"
                ? "Potential Match"
                : part.status === "verification"
                ? "Verification Required"
                : "Incompatible"}
            </span>

          </div>

          <p className="mt-1 text-xs text-slate-500">
            {part.partNumber}
          </p>

          <p className="mt-2 text-xs text-slate-500">
            {part.seller} · {part.distance != null && part.distance + " km away"}
          </p>

          <div className="mt-3 space-y-1">

            {part.matched.length > 0 && (
              <p className="flex items-center gap-1 text-xs text-green-700">
                <CheckCircle2 size={14} />
                {part.matched.length} of 10 specifications match
              </p>
            )}

            {part.mismatched.map(reason => (
              <p key={reason} className="text-xs text-red-600">
                ✕ {reason}
              </p>
            ))}

            {part.missing.length > 0 && (
              <p className="text-xs text-amber-700">
                Missing information: {part.missing.join(", ")}
              </p>
            )}

          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">

            <div>
              <p className="font-extrabold">
                ₹{part.price.toLocaleString("en-IN")}
              </p>

              <p className="text-xs text-slate-500">
                {part.quantity} units listed
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedProduct(part)}
              className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50"
            >
              View Details
            </button>

          </div>
        </div>
      ))}
    </div>

    <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
      Rule-based comparison using marketplace inventory.
      Potential matches are not certified replacements.
      Engineer approval and physical stock verification
      are required before procurement or installation.
    </p>

  </section>
)}

            <div className="mt-6 rounded-xl border border-slate-200 p-4">

              <h3 className="font-bold">
                {selectedProduct.seller}
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                {selectedProduct.location}
              </p>

              <p className="mt-1 text-sm font-medium text-blue-600">
                {selectedProduct.distance != null && selectedProduct.distance + " km away"}
              </p>

            </div>

            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
               Verify technical
              specifications and supplier availability
              before purchasing or installing a replacement.
            </p>

            <button
              type="button"
              disabled={getAvailableQuantity(selectedProduct) < 1}
              onClick={() => {
                canReserve ? setReservationPart(selectedProduct) : login();
                setSelectedProduct(null);
              }}
              className="mt-5 w-full rounded-xl bg-blue-600 py-3 font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {getAvailableQuantity(selectedProduct) > 0
                ? "Request This Part"
                : "No Available Stock"}
            </button>

          </div>
        </div>
      )}

      {/* AI image search modal */}
      {showImageSearch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="AI image search"
          className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl">

            <div className="flex items-center justify-between">

              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Camera />
                </div>

                <h2 className="text-2xl font-extrabold">
                  AI Part Finder
                </h2>
              </div>

              <button
                aria-label="Close image search"
                disabled={scanning}
                onClick={() => setShowImageSearch(false)}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X />
              </button>

            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Upload a clear photograph of the model number or manufacturer label. OCR reads printed text and searches marketplace inventory.
            </p>

            <label className="mt-6 flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-8 text-center hover:bg-blue-50">

              {uploadedImage ? (
                <img
                  src={uploadedImage}
                  alt="Uploaded spare part preview"
                  className="max-h-52 rounded-lg object-contain"
                />
              ) : (
                <>
                  <UploadCloud
                    size={45}
                    className="text-blue-500"
                  />

                  <p className="mt-4 font-semibold">
                    Click to upload a photograph
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    JPEG, PNG or WEBP · Maximum 5 MB
                  </p>
                </>
              )}

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={scanning}
                onChange={handleImageUpload}
                className="sr-only"
              />

            </label>

            {imageError && (
              <p className="mt-3 text-sm text-red-600">
                {imageError}
              </p>
            )}

            {uploadedImage && sessionStorage.token && <>
              <button className="p-3 text-blue-800" disabled={scanning} onClick={identify}>Send to AI classifier</button>
              {prediction && <p>Suggested category: {prediction} <button className="underline" onClick={()=>{handleSearch(prediction);setShowImageSearch(false)}}>Search inventory</button></p>}
            </>}
            {uploadedImage && (
              <button
                disabled={scanning}
                onClick={() => { setUploadedImage(null); setExtractedText(""); setScanDone(false); setImageError(""); }}
                className="mt-3 text-sm font-medium text-red-600"
              >
                Remove image
              </button>
            )}

            <button
              disabled={!uploadedImage || scanning}
              onClick={scanImage}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Search size={19} />
              {scanning ? scanProgress : "Scan Label & Find Parts"}
            </button>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Extracted text / manual model entry
              <textarea
                value={extractedText}
                disabled={scanning}
                onChange={event => { setExtractedText(event.target.value); setScanDone(true); }}
                placeholder="Enter or correct the model number here"
                rows={3}
                className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"
              />
            </label>

            {scanDone && !scanning && (
              <section className="mt-5 space-y-3" aria-live="polite">
                <h3 className="font-bold">Potential model matches ({labelMatches.length})</h3>
                {labelMatches.map(part => (
                  <div key={part.id} className="rounded-xl border border-slate-200 p-4">
                    <p className="font-bold">{part.name}</p>
                    <p className="text-sm text-slate-500">{part.brand} · {part.partNumber}</p>
                    <p className="mt-2 text-sm">₹{part.price.toLocaleString("en-IN")} · {part.quantity} units listed</p>
                    <button onClick={() => { setShowImageSearch(false); setSelectedProduct(part); }} className="mt-3 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-600">View Details</button>
                  </div>
                ))}
                {!labelMatches.length && (
                  <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    No matching model found. Correct the text, search manually, or raise an emergency request.
                    <button onClick={() => { setShowImageSearch(false); onSOS(extractedText.trim()); }} className="mt-3 block rounded-lg bg-red-600 px-4 py-2 font-semibold text-white">Raise Emergency SOS</button>
                  </div>
                )}
              </section>
            )}
            <p className="mt-3 text-center text-xs text-slate-500">
              OCR-based label search against marketplace inventory. Verify model, brand, specifications and physical stock. First scan may require internet to load OCR resources.
            </p>

          </div>
        </div>
      )}

      {reservationPart && (
        <ReservationModal
          key={reservationPart.id}
          part={reservationPart} onSuccess={refresh}
          onClose={() => {

            setReservationPart(null);
          }}
        />
      )}
    </main>
  );
}