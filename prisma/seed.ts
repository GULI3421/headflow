import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required.");
}

const prisma = new PrismaClient();

const categories = [
  {
    name_ru: "Котлы",
    name_ky: "Казандыктар",
    name_en: "Boilers", // <-- Добавлено
    slug: "boilers",
  },
  {
    name_ru: "Радиаторы",
    name_ky: "Радиаторлор",
    name_en: "Radiators", // <-- Добавлено
    slug: "radiators",
  },
  {
    name_ru: "Теплый пол",
    name_ky: "Жылуу пол",
    name_en: "Underfloor heating", // <-- Добавлено
    slug: "underfloor-heating",
  },
];

const variantDemoProducts = [
  {
    id: "64f000000000000000000101",
    title_ru: "ДЕМО · Труба отопительная PEX",
    brand: "Демонстрационный товар",
    category: "Теплый пол",
    price: 130,
    imageUrl: "/assets/hero-equipment.jpg",
    variants: [
      { id: "demo-pipe-d15", sku: "DEMO-PIPE-D15", label: "д 15", groupLabel: "Диаметр", price: 130, unit: "м", stock: 250 },
      { id: "demo-pipe-d20", sku: "DEMO-PIPE-D20", label: "д 20", groupLabel: "Диаметр", price: 165, unit: "м", stock: 180 },
      { id: "demo-pipe-d25", sku: "DEMO-PIPE-D25", label: "д 25", groupLabel: "Диаметр", price: 210, unit: "м", stock: 120 },
      { id: "demo-pipe-d32", sku: "DEMO-PIPE-D32", label: "д 32", groupLabel: "Диаметр", price: 290, unit: "м", stock: 70 },
    ],
  },
  {
    id: "64f000000000000000000102",
    title_ru: "ДЕМО · Фитинг для отопительной трубы",
    brand: "Демонстрационный товар",
    category: "Комплектующие и фитинги",
    price: 95,
    imageUrl: "/assets/hero-equipment.jpg",
    variants: [
      { id: "demo-fitting-d15", sku: "DEMO-FIT-D15", label: "д 15", groupLabel: "Диаметр", price: 95, unit: "шт", stock: 50 },
      { id: "demo-fitting-d20", sku: "DEMO-FIT-D20", label: "д 20", groupLabel: "Диаметр", price: 125, unit: "шт", stock: 36 },
      { id: "demo-fitting-d25", sku: "DEMO-FIT-D25", label: "д 25", groupLabel: "Диаметр", price: 180, unit: "шт", stock: 24 },
    ],
  },
  {
    id: "64f000000000000000000103",
    title_ru: "ДЕМО · Бак расширительный",
    brand: "Демонстрационный товар",
    category: "Буферные резервуары",
    price: 4500,
    imageUrl: "/assets/hero-equipment.jpg",
    variants: [
      { id: "demo-tank-24l", sku: "DEMO-TANK-24L", label: "24 л", groupLabel: "Объём", price: 4500, unit: "шт", stock: 9 },
      { id: "demo-tank-50l", sku: "DEMO-TANK-50L", label: "50 л", groupLabel: "Объём", price: 7800, unit: "шт", stock: 5 },
      { id: "demo-tank-100l", sku: "DEMO-TANK-100L", label: "100 л", groupLabel: "Объём", price: 13500, unit: "шт", stock: 3 },
      { id: "demo-tank-150l", sku: "DEMO-TANK-150L", label: "150 л", groupLabel: "Объём", price: 19800, unit: "шт", stock: 1 },
    ],
  },
  {
    id: "64f000000000000000000104",
    title_ru: "ДЕМО · Котёл отопительный",
    brand: "Демонстрационный товар",
    category: "Котлы",
    price: 42000,
    imageUrl: "/assets/hero-equipment.jpg",
    variants: [
      { id: "demo-boiler-12kw", sku: "DEMO-BOILER-12", label: "12 кВт", groupLabel: "Мощность", price: 42000, unit: "шт", stock: 5 },
      { id: "demo-boiler-16kw", sku: "DEMO-BOILER-16", label: "16 кВт", groupLabel: "Мощность", price: 52000, unit: "шт", stock: 3 },
      { id: "demo-boiler-24kw", sku: "DEMO-BOILER-24", label: "24 кВт", groupLabel: "Мощность", price: 68000, unit: "шт", stock: 2 },
    ],
  },
  {
    id: "64f000000000000000000105",
    title_ru: "ДЕМО · Радиатор отопительный",
    brand: "Демонстрационный товар",
    category: "Радиаторы",
    price: 5800,
    imageUrl: "/assets/hero-equipment.jpg",
    variants: [
      { id: "demo-radiator-4", sku: "DEMO-RAD-4", label: "4 секции", groupLabel: "Размер", price: 5800, unit: "шт", stock: 12 },
      { id: "demo-radiator-6", sku: "DEMO-RAD-6", label: "6 секций", groupLabel: "Размер", price: 8400, unit: "шт", stock: 8 },
      { id: "demo-radiator-8", sku: "DEMO-RAD-8", label: "8 секций", groupLabel: "Размер", price: 11000, unit: "шт", stock: 4 },
    ],
  },
];

async function main() {
  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name_ru: category.name_ru,
        name_ky: category.name_ky,
        name_en: category.name_en,
      },
      create: category,
    });
  }

  if (process.env.SEED_VARIANT_DEMOS === "true") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Refusing to seed demonstration products in production.");
    }

    for (const product of variantDemoProducts) {
      const stock = product.variants.reduce((total, variant) => total + variant.stock, 0);
      const data = {
        title_ru: product.title_ru,
        brand: product.brand,
        category: product.category,
        price: product.price,
        stock,
        stockQuantity: stock,
        imageUrl: product.imageUrl,
        badgeKey: "new",
        variants: product.variants as Prisma.InputJsonValue,
      };
      await prisma.product.upsert({
        where: { id: product.id },
        update: data,
        create: { id: product.id, ...data },
      });
    }
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
