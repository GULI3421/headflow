import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { normalizePhone, validatePhone } from "@/lib/phone";
import { prisma } from "@/src/lib/prisma";
import { getUserSession } from "@/src/lib/user-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class InvalidOrderError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findProductVariant(
  variantsValue: Prisma.JsonValue | null,
  powerVariantsValue: Prisma.JsonValue | null,
  variantId: string,
  variantLabel: string,
) {
  if (Array.isArray(variantsValue)) {
    const variant = variantsValue.find((item) => (
      isRecord(item)
      && ((variantId && item.id === variantId) || (variantLabel && item.label === variantLabel))
    ));
    if (isRecord(variant) && typeof variant.price === "number") {
      return {
        id: typeof variant.id === "string" ? variant.id : variantId || variantLabel,
        label: typeof variant.label === "string" ? variant.label : variantLabel,
        price: variant.price,
        stock: typeof variant.stock === "number" ? variant.stock : undefined,
      };
    }
  }

  if (!Array.isArray(powerVariantsValue)) return null;
  const legacyValue = variantId || variantLabel;
  const legacyVariant = powerVariantsValue.find((item) => isRecord(item) && item.power === legacyValue);
  if (!isRecord(legacyVariant) || typeof legacyVariant.power !== "string" || typeof legacyVariant.price !== "number") {
    return null;
  }
  return {
    id: legacyVariant.power,
    label: legacyVariant.power,
    price: legacyVariant.price,
    stock: typeof legacyVariant.stockQuantity === "number" ? legacyVariant.stockQuantity : undefined,
  };
}

export async function GET() {
  try {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        orderNumber: true,
        createdAt: true,
        status: true,
        items: {
          select: {
            name: true,
            variant: true,
            quantity: true,
          },
        },
        totalAmount: true,
      },
    });

    return NextResponse.json({
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        status: order.status,
        items: order.items.map(({ name, variant, quantity }) => ({ name, variant, quantity })),
        totalAmount: order.totalAmount,
      })),
    });
  } catch (error) {
    console.error("Failed to load public orders", error);
    return NextResponse.json({ error: "Не удалось загрузить список заказов." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let phase = "request validation";
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new InvalidOrderError("Некорректные данные заказа.");

    const orderNumber = typeof body.orderNumber === "string" ? body.orderNumber.trim() : "";
    const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
    const customerPhone = typeof body.customerPhone === "string" ? body.customerPhone.trim() : "";
    if (body.customerComment !== undefined && body.customerComment !== null && typeof body.customerComment !== "string") {
      throw new InvalidOrderError("Комментарий к заказу должен быть текстом.");
    }
    const customerComment = typeof body.customerComment === "string" ? body.customerComment.trim() : "";

    if (!/^[A-Z0-9-]{6,64}$/i.test(orderNumber)) {
      throw new InvalidOrderError("Укажите корректный номер заказа.");
    }
    if (!customerName || customerName.length > 200) {
      throw new InvalidOrderError("Укажите имя клиента (не более 200 символов).");
    }
    const phoneError = validatePhone(customerPhone);
    if (phoneError) throw new InvalidOrderError(phoneError);
    if (customerComment.length > 4000) {
      throw new InvalidOrderError("Комментарий не должен превышать 4000 символов.");
    }
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
      throw new InvalidOrderError("В заказе должна быть хотя бы одна позиция.");
    }

    const rawItems = body.items.map((item) => {
      if (!isRecord(item)) throw new InvalidOrderError("Некорректная позиция заказа.");
      if (item.variant !== undefined && item.variant !== null && typeof item.variant !== "string") {
        throw new InvalidOrderError("Проверьте вариант товара.");
      }
      const variant = typeof item.variant === "string" ? item.variant.trim() : "";
      if (item.variantId !== undefined && item.variantId !== null && typeof item.variantId !== "string") {
        throw new InvalidOrderError("Проверьте идентификатор варианта товара.");
      }
      const variantId = typeof item.variantId === "string" ? item.variantId.trim() : "";
      const productId = typeof item.productId === "string" ? item.productId : "";
      const quantity = item.quantity;

      if (!/^[\da-f]{24}$/i.test(productId) || variant.length > 120 || variantId.length > 120 || variantId.includes("::")) {
        throw new InvalidOrderError("Проверьте товар и его вариант.");
      }
      if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
        throw new InvalidOrderError("Количество товара должно быть положительным целым числом.");
      }

      return { productId, variantId, variant, quantity };
    });
    const productIds = [...new Set(rawItems.map((item) => item.productId))];
    phase = "product lookup";
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, title_ru: true, price: true, stock: true, stockQuantity: true, variants: true, powerVariants: true },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));
    const items = rawItems.map(({ productId, variantId, variant, quantity }) => {
      const product = productsById.get(productId);
      if (!product) throw new InvalidOrderError("Один из товаров больше недоступен. Обновите корзину и попробуйте снова.");

      const selectedVariant = variantId || variant
        ? findProductVariant(product.variants, product.powerVariants, variantId, variant)
        : null;
      const hasVariants = (Array.isArray(product.variants) && product.variants.length > 0)
        || (Array.isArray(product.powerVariants) && product.powerVariants.length > 0);
      if ((variantId || variant) && !selectedVariant) {
        throw new InvalidOrderError(`Вариант «${variant}» товара «${product.title_ru}» больше недоступен.`);
      }
      if (hasVariants && !selectedVariant) {
        throw new InvalidOrderError(`Выберите вариант товара «${product.title_ru}».`);
      }
      const availableStock = selectedVariant ? selectedVariant.stock : product.stockQuantity ?? product.stock;
      if (typeof availableStock === "number" && quantity > availableStock) {
        throw new InvalidOrderError(`Недостаточно товара «${product.title_ru}» в выбранной вариации.`);
      }

      const name = typeof product.title_ru === "string" ? product.title_ru.trim() : "";
      const unitPrice = selectedVariant?.price ?? product.price;
      if (!name || name.length > 300 || !Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new InvalidOrderError("У товара указана некорректная цена или название.");
      }

      const lineTotal = unitPrice * quantity;
      if (!Number.isFinite(lineTotal)) throw new InvalidOrderError("Сумма позиции заказа слишком велика.");

      return {
        productId,
        name,
        variant: selectedVariant?.label ?? (variant || null),
        variantId: selectedVariant?.id ?? null,
        quantity,
        unitPrice,
        lineTotal,
      };
    });
    const totalAmount = items.reduce((total, item) => total + item.lineTotal, 0);
    if (!Number.isFinite(totalAmount)) throw new InvalidOrderError("Итоговая сумма заказа слишком велика.");

    phase = "order creation";
    const userSession = await getUserSession(request);
    const order = await prisma.order.create({
      data: {
        orderNumber,
        userId: userSession?.userId,
        customerName,
        customerPhone: normalizePhone(customerPhone),
        customerComment: customerComment || null,
        items,
        totalAmount,
      },
    });

    return NextResponse.json({
      order: {
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        status: order.status,
        items: order.items.map(({ name, variant, variantId, quantity, unitPrice, lineTotal }) => ({
          name,
          variant,
          variantId,
          quantity,
          unitPrice,
          lineTotal,
        })),
        totalAmount: order.totalAmount,
      },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidOrderError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Тело запроса содержит некорректный JSON." }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Заказ с таким номером уже существует. Попробуйте оформить его ещё раз." }, { status: 409 });
    }
    const errorDetails = error instanceof Error ? error.message : String(error);
    const errorCode = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
    console.error("Failed to save order", { phase, error });
    return NextResponse.json({
      error: "Не удалось сохранить заказ. Корзина не очищена, попробуйте ещё раз.",
      ...(process.env.NODE_ENV === "development" && {
        details: errorDetails,
        phase,
        ...(errorCode ? { code: errorCode } : {}),
      }),
    }, { status: 500 });
  }
}
