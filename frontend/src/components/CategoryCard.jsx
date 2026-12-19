import { useState } from "react";
import {
  Radio,
  CircleDot,
  Zap,
  Wind,
  Settings,
  Circle
} from "lucide-react";

const categoryIcons = {
  sensors: Radio,
  bearings: CircleDot,
  electrical: Zap,
  pneumatics: Wind,
  belts: Settings,
  seals: Circle
};

export default function CategoryCard({ category, onSelect }) {
  const [imageError, setImageError] = useState(false);
  const Icon = categoryIcons[category.slug] || Settings;

  return (
    <button
      type="button"
      onClick={() => onSelect(category.slug)}
      className="group flex w-full flex-col items-center gap-3 text-center"
    >
      <div
        style={{ backgroundColor: category.color }}
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl transition duration-300 group-hover:-translate-y-1 group-hover:shadow-md"
      >
        {imageError || !category.image ? (
          <Icon
            size={58}
            strokeWidth={1.4}
            className="text-slate-700"
          />
        ) : (
          <img
            src={category.image}
            alt={category.name}
            onError={() => setImageError(true)}
            className="absolute inset-0 h-full w-full object-contain p-4 mix-blend-multiply transition-transform duration-300 group-hover:scale-110"
          />
        )}
      </div>

      <h3 className="text-sm font-semibold text-slate-800 transition group-hover:text-blue-600">
        {category.name}
      </h3>
    </button>
  );
}