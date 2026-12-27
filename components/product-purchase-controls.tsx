"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ProductVariant } from "@/lib/products";

function getPowerValue(label: string) {
  const match = label.match(/\d+(?:[.,]\d+)?/u);
  return match ? Number(match[0].replace(",", ".")) : null;
}

export function VariantSelector({
  variants,
  selectedVariantId,
  onSelect,
}: {
  variants: ProductVariant[];
  selectedVariantId: string;
  onSelect: (variantId: string) => void;
}) {
  const { t } = useTranslation();

  if (variants.length === 0) return null;

  const groupLabel = variants[0].groupLabel;
  const groupKey: Record<string, string> = {
    "Размер": "size",
    "Диаметр": "diameter",
    "Объём": "volume",
    "Мощность": "power",
  };
  const translatedGroupLabel = groupKey[groupLabel]
    ? t(`products.variantGroups.${groupKey[groupLabel]}`, { defaultValue: groupLabel })
    : groupLabel;
  const displayedVariants = groupLabel === "Мощность"
    ? [...variants].sort((left, right) => {
      const leftPower = getPowerValue(left.label);
      const rightPower = getPowerValue(right.label);

      if (leftPower === null) return rightPower === null ? 0 : 1;
      if (rightPower === null) return -1;
      return leftPower - rightPower;
    })
    : variants;

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-bold text-black/60 dark:text-white/60">{translatedGroupLabel}:</legend>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {displayedVariants.map((variant) => {
          const selected = variant.id === selectedVariantId;

          return (
            <button
              aria-pressed={selected}
              className={`min-h-8 max-w-full whitespace-normal break-words rounded-md border px-2.5 py-1 text-left text-xs font-bold transition ${
                selected
                  ? "border-[#FF4F00] bg-[#FF4F00] text-white"
                  : "border-black/10 bg-white text-black/70 hover:border-[#FF4F00] dark:border-white/15 dark:bg-white/5 dark:text-white/75"
              }`}
              key={variant.id}
              onClick={() => onSelect(variant.id)}
              type="button"
            >
              {variant.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function QuantityControl({
  quantity,
  maxQuantity,
  onChange,
  compact = false,
  className = "",
}: {
  quantity: number;
  maxQuantity?: number;
  onChange: (quantity: number) => void;
  compact?: boolean;
  className?: string;
}) {
  const atMaximum = maxQuantity !== undefined && quantity >= maxQuantity;

  return (
    <div className={`inline-flex shrink-0 items-center rounded-md border border-black/10 bg-white dark:border-white/15 dark:bg-white/5 ${compact ? "h-9 lg:h-11" : "h-11"} ${className}`}>
      <button
        aria-label="Уменьшить количество"
        className={`grid ${compact ? "size-8 lg:size-9" : "size-9"} place-items-center rounded-l-md text-zinc-600 transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-white/10`}
        disabled={quantity <= 1}
        onClick={() => onChange(Math.max(1, quantity - 1))}
        type="button"
      >
        <Minus size={15} aria-hidden />
      </button>
      <output aria-label="Количество" className="min-w-7 px-1 text-center text-sm font-bold" aria-live="polite">
        {quantity}
      </output>
      <button
        aria-label="Увеличить количество"
        className={`grid ${compact ? "size-8 lg:size-9" : "size-9"} place-items-center rounded-r-md text-zinc-600 transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-white/10`}
        disabled={atMaximum}
        onClick={() => onChange(Math.min(quantity + 1, maxQuantity ?? Number.POSITIVE_INFINITY))}
        type="button"
      >
        <Plus size={15} aria-hidden />
      </button>
    </div>
  );
}
