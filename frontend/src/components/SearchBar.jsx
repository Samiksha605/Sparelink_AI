import { useState } from "react";
import { Search, Camera } from "lucide-react";

export default function SearchBar({ onSearch, onImageSearch }) {
  const [query, setQuery] = useState("");

  const popularSearches = [
    "Proximity Sensor",
    "6205 Bearing",
    "Solenoid Valve",
    "Timing Belt"
  ];

  function handleSubmit(e) {
    e.preventDefault();
    onSearch(query.trim());
  }

  function handlePopularSearch(term) {
    setQuery(term);
    onSearch(term);
  }

  return (
    <div className="w-full">

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100"
      >
        <Search
          size={23}
          className="ml-3 shrink-0 text-slate-400"
        />

        <input
          type="search"
          aria-label="Search industrial spare parts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search parts, brands, model numbers..."
          className="w-full min-w-0 bg-transparent py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 md:text-base"
        />

        <button
          type="button"
          onClick={onImageSearch}
          title="Search by image"
          aria-label="Search by image"
          className="shrink-0 border-l border-slate-200 px-3 text-blue-600 transition hover:text-blue-800"
        >
          <Camera size={24} />
        </button>

        <button
          type="submit"
          className="shrink-0 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 md:px-8"
        >
          Search
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">
          Popular searches:
        </span>

        {popularSearches.map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => handlePopularSearch(term)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
          >
            {term}
          </button>
        ))}
      </div>

    </div>
  );
}