import type { LegacyPowerVariant, Product, ProductVariant } from "@/lib/products";

type ProductVariantSource = {
  variants?: ProductVariant[] | null;
  powerVariants?: LegacyPowerVariant[] | null;
};

function isProductVariant(value: unknown): value is ProductVariant {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const variant = value as Record<string, unknown>;

  return typeof variant.id === "string"
    && Boolean(variant.id.trim())
    && typeof variant.label === "string"
    && Boolean(variant.label.trim())
    && typeof variant.groupLabel === "string"
    && Boolean(variant.groupLabel.trim())
    && typeof variant.price === "number"
    && Number.isFinite(variant.price)
    && variant.price >= 0
    && typeof variant.unit === "string"
    && Boolean(variant.unit.trim())
    && (variant.stock === undefined || (typeof variant.stock === "number" && Number.isInteger(variant.stock) && variant.stock >= 0));
}

export function getProductVariants(product: ProductVariantSource): ProductVariant[] {
  if (Array.isArray(product.variants)) {
    const variants = product.variants.filter(isProductVariant);
    if (variants.length > 0) return variants;
  }

  return (product.powerVariants ?? []).map((variant) => ({
    id: variant.power,
    label: variant.power,
    groupLabel: "Мощность",
    price: variant.price,
    oldPrice: variant.oldPrice,
    unit: "шт",
    stock: variant.stockQuantity,
  }));
}

export function getDefaultProductVariant(variants: ProductVariant[]) {
  return variants.find((variant) => variant.stock === undefined || variant.stock > 0) ?? variants[0];
}

export function getVariantStock(variant: ProductVariant | undefined, productStock?: number) {
  return variant ? variant.stock : productStock;
}

export function getCartItemId(productId: string, variantId?: string) {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function parseProductVariants(value: unknown): ProductVariant[] {
  if (!Array.isArray(value)) throw new Error("Variations must be an array.");

  const variants = value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error("Each variation must be an object.");
    }

    const data = entry as Record<string, unknown>;
    const sku = typeof data.sku === "string" ? data.sku.trim() : undefined;
    const idValue = typeof data.id === "string" ? data.id.trim() : "";
    const id = idValue || sku || "";
    const label = typeof data.label === "string" ? data.label.trim() : "";
    const groupLabel = typeof data.groupLabel === "string" ? data.groupLabel.trim() : "";
    const unit = typeof data.unit === "string" ? data.unit.trim() : "шт";
    const price = typeof data.price === "number" || (typeof data.price === "string" && data.price.trim())
      ? Number(data.price)
      : Number.NaN;
    const oldPrice = data.oldPrice == null || data.oldPrice === ""
      ? null
      : Number(data.oldPrice);
    const stock = data.stock == null || data.stock === ""
      ? undefined
      : Number(data.stock);

    if (
      !id
      || id.length > 120
      || id.includes("::")
      || !label
      || label.length > 120
      || !groupLabel
      || groupLabel.length > 80
      || !unit
      || unit.length > 24
      || !Number.isFinite(price)
      || price < 0
      || (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < 0))
      || (stock !== undefined && (!Number.isInteger(stock) || stock < 0))
      || (sku !== undefined && sku.length > 120)
    ) {
      throw new Error("Each variation needs an id or SKU, label, group, valid price, and optional non-negative stock.");
    }

    return {
      id,
      ...(sku ? { sku } : {}),
      label,
      groupLabel,
      price,
      oldPrice,
      unit,
      ...(stock !== undefined ? { stock } : {}),
    };
  });

  if (new Set(variants.map((variant) => variant.id)).size !== variants.length) {
    throw new Error("Variation ids must be unique.");
  }

  return variants;
}

