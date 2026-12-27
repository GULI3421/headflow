import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdminSession } from "@/src/lib/admin-api-auth";
import { prisma } from "@/src/lib/prisma";
import { parseProductVariants } from "@/lib/product-variants";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

class InvalidProductError extends Error {}

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

const productCardSelect = {
  id: true,
  title_ru: true,
  title_ky: true,
  title_en: true,
  price: true,
  unit: true,
  old_price: true,
  oldPrice: true,
  stock: true,
  stockQuantity: true,
  variants: true,
  powerVariants: true,
  image_id: true,
  imageUrl: true,
  category: true,
  subcategory: true,
  description: true,
  brand: true,
  badgeKey: true,
  energyClass: true,
  pressure: true,
  power: true,
  description_ru: true,
  description_ky: true,
  description_en: true,
} satisfies Prisma.ProductSelect;

function safeImageUrl(imageUrl: string | null) {
  return imageUrl && imageUrl.length <= 2048 && !/^data:/i.test(imageUrl) ? imageUrl : null;
}

function getSafeErrorDetails(error: unknown) {
  let code = "UNKNOWN";
  let message = "Unknown error";

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    code = error.code;
    message = error.message;
  } else if (error instanceof Prisma.PrismaClientValidationError) {
    code = "PRISMA_VALIDATION";
    message = error.message;
  } else if (error instanceof Error) {
    message = error.message;
    if ("errorCode" in error && typeof error.errorCode === "string") {
      code = error.errorCode;
    } else if ("code" in error && typeof error.code === "string") {
      code = error.code;
    } else {
      code = error.name;
    }
  }

  return {
    code,
    message: message
      .replace(/mongodb(?:\+srv)?:\/\/[^\s"'`<>]+/gi, "[MongoDB connection string redacted]")
      .slice(0, 1000),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown) {
  if (typeof value === "string") {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
    : [];
}

function numberValue(value: unknown) {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
}

function productData(value: unknown): Prisma.ProductUncheckedCreateInput {
  if (!isRecord(value)) throw new InvalidProductError("Product data must be an object.");

  const titleValue = value.title_ru ?? value.title;
  const title = typeof titleValue === "string" ? titleValue.trim() : "";
  const price = numberValue(value.price);
  const category = typeof value.category === "string" ? value.category.trim() : "";

  if (!title || !category || !Number.isFinite(price) || price < 0) {
    throw new InvalidProductError("Title, category, and a valid price are required.");
  }

  const data: Prisma.ProductUncheckedCreateInput = {
    title_ru: title,
    price,
    category,
    unit: typeof value.unit === "string" && value.unit.trim() ? value.unit.trim() : "шт",
    image_id: stringArray(value.image_id ?? value.images),
    power_options: stringArray(value.power_options),
  };
  if (value.specs !== undefined && value.specs !== null && value.specs !== "") {
    data.specs = value.specs as Prisma.InputJsonValue;
  }
  const stockQuantityValue = value.stockQuantity;
  const hasStockQuantity = stockQuantityValue !== undefined && stockQuantityValue !== null && stockQuantityValue !== "";
  const stockValue = hasStockQuantity ? stockQuantityValue : value.stock;
  if (stockValue !== undefined && stockValue !== null && stockValue !== "") {
    const stock = numberValue(stockValue);
    if (!Number.isInteger(stock) || stock < 0) throw new InvalidProductError("Stock must be a non-negative whole number.");
    data.stockQuantity = stock;
    data.stock = stock;
    data.initialStock = stock;
  }
  const oldPriceValue = value.oldPrice !== undefined ? value.oldPrice : value.old_price;
  if (oldPriceValue === null || oldPriceValue === "") {
    data.oldPrice = null;
    data.old_price = null;
  } else if (oldPriceValue !== undefined) {
    const oldPrice = numberValue(oldPriceValue);
    if (!Number.isFinite(oldPrice) || oldPrice < 0) throw new InvalidProductError("Old price must be non-negative.");
    data.oldPrice = oldPrice;
    data.old_price = oldPrice;
  }
  if (value.powerVariants !== undefined && !Array.isArray(value.powerVariants)) {
    throw new InvalidProductError("Power variants must be an array.");
  }
  if (Array.isArray(value.powerVariants)) {
    const variants = value.powerVariants.map((entry) => {
      if (!isRecord(entry)) throw new InvalidProductError("Invalid power variant.");
      const power = String(entry.power ?? "").trim();
      const price = numberValue(entry.price);
      const stockQuantity = numberValue(entry.stockQuantity);
      const oldPrice = entry.oldPrice == null || entry.oldPrice === "" ? null : numberValue(entry.oldPrice);
      if (!power || !Number.isFinite(price) || price < 0 || (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < 0)) || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
        throw new InvalidProductError("Each power option needs a name, valid price, and whole non-negative stock.");
      }
      return { power, price, oldPrice, stockQuantity, initialStock: stockQuantity };
    });
    data.powerVariants = variants as Prisma.InputJsonValue;
  }
  if ("variants" in value) {
    try {
      const variants = parseProductVariants(value.variants);
      data.variants = variants.map((variant) => ({ ...variant, initialStock: variant.stock ?? 0 })) as Prisma.InputJsonValue;
      if (variants.length > 0 && variants.every((variant) => variant.stock !== undefined)) {
        const totalStock = variants.reduce((total, variant) => total + (variant.stock ?? 0), 0);
        data.stock = totalStock;
        data.stockQuantity = totalStock;
      }
    } catch (error) {
      throw new InvalidProductError(error instanceof Error ? error.message : "Invalid product variations.");
    }
  }
  if (value.stock !== undefined && value.stock !== null && value.stock !== "") {
    const stock = numberValue(value.stock);
    if (!Number.isInteger(stock) || stock < 0) throw new InvalidProductError("Stock must be a non-negative whole number.");
    data.stock = stock;
  }
  if (data.stockQuantity !== undefined) data.initialStock = data.stockQuantity;

  const imageUrl = value.imageUrl;
  if (imageUrl !== undefined) {
    if (imageUrl === null || imageUrl === "") {
      data.imageUrl = null;
    } else if (typeof imageUrl !== "string" || imageUrl.length > 2048 || /^data:/i.test(imageUrl)) {
      throw new InvalidProductError("Укажите URL или путь загруженного изображения, а не встроенные данные изображения.");
    } else {
      data.imageUrl = imageUrl.trim() || null;
    }
  }

  const optionalStrings = [
    "title_ky",
    "title_en",
    "description_ru",
    "description_ky",
    "description_en",
    "subcategory",
    "description",
    "brand",
    "badgeKey",
    "energyClass",
    "pressure",
    "power",
  ] as const;
  for (const key of optionalStrings) {
    const field = value[key];
    if (typeof field === "string" && field.trim()) data[key] = field.trim();
  }
  for (const key of ["certificateUrl", "certificateFileName", "passportUrl", "passportFileName"] as const) {
    const field = value[key];
    if (field === null || field === "") {
      data[key] = null;
    } else if (typeof field === "string") {
      data[key] = field;
    } else if (field !== undefined) {
      throw new InvalidProductError(`${key} must be a string or null.`);
    }
  }

  return data;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const cartProjection = params.get("projection") === "cart";
  const adminProjection = params.get("projection") === "admin";
  const ids = params.get("ids")?.split(",").filter((id) => /^[\da-f]{24}$/i.test(id));
  const exclude = params.get("exclude");
  const where: Prisma.ProductWhereInput = {};

  if (ids) where.id = { in: ids };
  const category = params.get("category")?.trim();
  const subcategory = params.get("subcategory")?.trim();
  if (category) where.category = { equals: category, mode: "insensitive" };
  if (subcategory) where.subcategory = { equals: subcategory, mode: "insensitive" };
  if (exclude && /^[\da-f]{24}$/i.test(exclude)) where.id = { not: exclude };

  const search = params.get("search")?.trim();
  if (search) {
    where.OR = [
      { title_ru: { contains: search, mode: "insensitive" } },
      { title_ky: { contains: search, mode: "insensitive" } },
      { title_en: { contains: search, mode: "insensitive" } },
    ];
  }

  try {
    if (params.get("countOnly") === "true") {
      const total = await prisma.product.count({ where });
      return NextResponse.json({ total }, { headers: noStoreHeaders });
    }

    const requestedLimit = Number(params.get("limit") ?? (ids?.length || 100));
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 100;
    if (cartProjection) {
      const documents = await prisma.product.findMany({
        where,
        take: limit,
        orderBy: { id: "desc" },
        select: {
          id: true,
          title_ru: true,
          title_ky: true,
          title_en: true,
          price: true,
          stock: true,
          stockQuantity: true,
          variants: true,
          powerVariants: true,
          image_id: true,
          imageUrl: true,
        },
      });
      return NextResponse.json({
        total: documents.length,
        documents: documents.map((document) => ({ ...document, imageUrl: safeImageUrl(document.imageUrl) })),
      }, { headers: noStoreHeaders });
    }

    if (adminProjection) {
      const documents = await prisma.product.findMany({ where, take: limit, orderBy: { id: "desc" } });
      return NextResponse.json({
        documents: documents.map((document) => ({ ...document, imageUrl: safeImageUrl(document.imageUrl) })),
      }, { headers: noStoreHeaders });
    }

    const documents = await prisma.product.findMany({
      where,
      take: limit,
      orderBy: { id: "desc" },
      select: productCardSelect,
    });
    return NextResponse.json({
      documents: documents.map((document) => ({ ...document, imageUrl: safeImageUrl(document.imageUrl) })),
    }, { headers: noStoreHeaders });
  } catch (error) {
    const details = getSafeErrorDetails(error);
    const code = /^[a-z0-9_-]{1,64}$/i.test(details.code) && details.code !== "UNKNOWN"
      ? details.code
      : "PRODUCTS_LOAD_FAILED";
    console.error("GET /api/products failed", details);
    return NextResponse.json(
      {
        error: "Не удалось загрузить товары. Попробуйте позже.",
        code,
        ...(process.env.NODE_ENV === "development" ? { details } : {}),
      },
      { status: 500, headers: noStoreHeaders },
    );
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminSession(request);
  if (unauthorized) return unauthorized;

  try {
    const product = await prisma.product.create({ data: productData(await request.json()) });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidProductError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({
        error: "Тело запроса содержит некорректный JSON.",
      }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientValidationError) {
      const unknownField = error.message.match(/Unknown argument [`'\"]([^`'\"]+)[`'\"]/i)?.[1];
      const schemaFields = new Set([
        "oldPrice", "stockQuantity", "initialStock", "unit", "variants", "powerVariants", "imageUrl", "specs",
        "old_price", "image_id", "power_options", "certificateUrl", "certificateFileName",
        "passportUrl", "passportFileName",
      ]);
      if (unknownField && schemaFields.has(unknownField)) {
        console.error("POST /api/products Prisma Client is stale for the current schema", { unknownField, message: error.message });
        return NextResponse.json({
          error: "Не удалось сохранить товар. Обновите страницу и попробуйте ещё раз.",
          code: "STALE_PRISMA_CLIENT",
        }, { status: 503 });
      }
      console.error("POST /api/products Prisma validation error", error.message);
      return NextResponse.json({
        error: "Проверьте формат цены, остатка, вариантов и характеристик товара.",
      }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.error("POST /api/products Prisma request error", { code: error.code, message: error.message, meta: error.meta });
      const validationCodes = new Set(["P2000", "P2009", "P2011", "P2012", "P2023"]);
      const isValidationError = validationCodes.has(error.code);
      return NextResponse.json({
        error: isValidationError
          ? "Проверьте цену, остаток, варианты и характеристики товара."
          : "Не удалось добавить товар. Попробуйте ещё раз.",
        code: error.code,
      }, { status: isValidationError ? 400 : 500 });
    }
    console.error("POST /api/products failed", error);
    return NextResponse.json({
      error: "Не удалось добавить товар. Попробуйте ещё раз.",
      code: "PRODUCT_CREATE_FAILED",
    }, { status: 500 });
  }
}
