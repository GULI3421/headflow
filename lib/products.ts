import { categoryHref } from "@/lib/catalog";

export type ProductVariant = {
  id: string;
  sku?: string;
  label: string;
  groupLabel: string;
  price: number;
  oldPrice?: number | null;
  unit: string;
  stock?: number;
};

export type LegacyPowerVariant = {
  power: string;
  price: number;
  oldPrice?: number | null;
  stockQuantity: number;
};

export type Product = {
  id: string;
  i18nKey?: string;
  name: string;
  brand: string;
  category: string;
  subcategory?: string;
  price: number;
  oldPrice?: number | null;
  stockQuantity?: number;
  variants?: ProductVariant[];
  unit?: string;
  powerVariants?: LegacyPowerVariant[];
  variantPower?: string;
  image: string;
  badgeKey: "inStock" | "new";
  badge: string;
  energyClass: string;
  pressure: string;
  power: string;
  description: string;
};

export const categories = [
  {
    i18nKey: "boilers",
    title: "Котлы",
    href: categoryHref("Котлы"),
    summary: "Газовые, электрические и твердотопливные котлы с подбором по реальной теплопотере объекта.",
    image: "/assets/category-boilers.webp",
  },
  {
    i18nKey: "radiators",
    title: "Радиаторы",
    href: categoryHref("Радиаторы"),
    summary: "Панельные, вертикальные и дизайн-радиаторы с проверенной теплоотдачей и рабочим давлением.",
    image: "/assets/heat.png",
  },
  {
    i18nKey: "underfloor",
    title: "Теплый пол",
    href: categoryHref("Теплый пол"),
    summary: "Коллекторы, трубы, терморегуляторы и комплектующие для полноценной системы теплого пола.",
    image: "/assets/underfloor-manifold.jpg",
  },
];
