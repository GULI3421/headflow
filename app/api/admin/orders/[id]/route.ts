import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdminSession } from "@/src/lib/admin-api-auth";
import { prisma } from "@/src/lib/prisma";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

type OrderStatus = "NEW" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
type InventoryOrderItem = {
  productId?: string | null;
  variantId?: string | null;
  inventoryDeducted?: number | null;
  name: string;
  variant: string | null;
  quantity: number;
  unitPrice: number;
};

type InventoryAdjustment = {
  deductedQuantity: number;
  productId: string;
  variant: string | null;
};

class OrderNotFoundError extends Error {}
class OrderConflictError extends Error {}
class InventoryUpdateError extends Error {}

const inventoryProductSelect = {
  id: true,
  title_ru: true,
  stock: true,
  stockQuantity: true,
  variants: true,
  powerVariants: true,
} satisfies Prisma.ProductSelect;

function isOrderStatus(value: unknown): value is OrderStatus {
  return value === "NEW" || value === "IN_PROGRESS" || value === "COMPLETED" || value === "CANCELLED";
}

function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function productHasVariants(product: { variants: Prisma.JsonValue | null; powerVariants: Prisma.JsonValue | null }) {
  return (Array.isArray(product.variants) && product.variants.length > 0)
    || (Array.isArray(product.powerVariants) && product.powerVariants.length > 0);
}

function productHasVariant(
  product: { variants: Prisma.JsonValue | null; powerVariants: Prisma.JsonValue | null },
  variantId: string,
  variantLabel: string,
) {
  const normalizedId = normalizeText(variantId);
  const normalizedLabel = normalizeText(variantLabel);
  const matches = (variant: Prisma.JsonValue) => (
    isJsonObject(variant)
    && (
      (typeof variant.id === "string" && normalizeText(variant.id) === normalizedId)
      || (typeof variant.label === "string" && normalizeText(variant.label) === normalizedLabel)
      || (typeof variant.power === "string" && (normalizeText(variant.power) === normalizedId || normalizeText(variant.power) === normalizedLabel))
    )
  );
  return (Array.isArray(product.variants) && product.variants.some(matches))
    || (Array.isArray(product.powerVariants) && product.powerVariants.some(matches));
}

function productHasVariantPrice(
  product: { variants: Prisma.JsonValue | null; powerVariants: Prisma.JsonValue | null },
  price: number,
) {
  const matchesPrice = (variant: Prisma.JsonValue) => isJsonObject(variant) && variant.price === price;
  return (Array.isArray(product.variants) && product.variants.some(matchesPrice))
    || (Array.isArray(product.powerVariants) && product.powerVariants.some(matchesPrice));
}

async function findInventoryProduct(
  transaction: Prisma.TransactionClient,
  item: InventoryOrderItem,
) {
  if (item.productId) {
    if (!/^[\da-f]{24}$/i.test(item.productId)) {
      throw new InventoryUpdateError(`У товара «${item.name}» указан некорректный идентификатор.`);
    }
    const product = await transaction.product.findUnique({
      where: { id: item.productId },
      select: inventoryProductSelect,
    });
    if (!product) {
      throw new InventoryUpdateError(`Товар «${item.name}» из заказа больше не найден.`);
    }
    return product;
  }

  const itemName = normalizeText(item.name);
  if (!itemName) {
    throw new InventoryUpdateError("В позиции заказа не указано название товара.");
  }

  const nameCandidates = await transaction.product.findMany({
    where: { title_ru: { contains: item.name.trim(), mode: "insensitive" } },
    select: inventoryProductSelect,
  });
  const exactMatches = nameCandidates.filter((product) => normalizeText(product.title_ru) === itemName);
  const matches = exactMatches.length > 0
    ? exactMatches
    : nameCandidates.filter((product) => normalizeText(product.title_ru).includes(itemName));

  const requestedVariant = item.variantId ?? item.variant ?? "";
  if (requestedVariant) {
    const variantMatches = matches.filter((product) => productHasVariant(product, requestedVariant, item.variant ?? ""));
    if (variantMatches.length === 1) return variantMatches[0];
    if (variantMatches.length > 1) {
      throw new InventoryUpdateError(`Найдено несколько товаров «${item.name}» с вариантом «${requestedVariant}».`);
    }
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new InventoryUpdateError(`Не удалось однозначно определить товар «${item.name}» для списания.`);
    }
    throw new InventoryUpdateError(`Не удалось найти товар «${item.name}» с вариантом «${requestedVariant}» для списания.`);
  }

  const priceMatches = matches.filter((product) => productHasVariantPrice(product, item.unitPrice));
  if (priceMatches.length === 1) return priceMatches[0];
  if (priceMatches.length > 1) {
    throw new InventoryUpdateError(`Найдено несколько товаров «${item.name}» с ценой ${item.unitPrice} для списания.`);
  }

  const withoutVariants = matches.filter((product) => !productHasVariants(product));
  if (withoutVariants.length === 1) return withoutVariants[0];
  if (withoutVariants.length > 1 || matches.length > 1) {
    throw new InventoryUpdateError(`Найдено несколько товаров «${item.name}» для списания; укажите productId в заказе.`);
  }
  if (matches.length === 1) return matches[0];

  throw new InventoryUpdateError(`Не удалось найти товар «${item.name}» для списания.`);
}

async function adjustProductStock(
  transaction: Prisma.TransactionClient,
  item: InventoryOrderItem,
  quantityDelta: number,
): Promise<InventoryAdjustment> {
  const product = await findInventoryProduct(transaction, item);
  const genericVariants = Array.isArray(product.variants) ? product.variants : [];
  if (genericVariants.length > 0) {
    const requestedVariantId = item.variantId ?? "";
    const requestedVariantLabel = item.variant ?? "";
    let variantIndex = genericVariants.findIndex((variant) => (
      isJsonObject(variant)
      && (
        (requestedVariantId && typeof variant.id === "string" && normalizeText(variant.id) === normalizeText(requestedVariantId))
        || (requestedVariantLabel && typeof variant.label === "string" && normalizeText(variant.label) === normalizeText(requestedVariantLabel))
      )
    ));

    if (variantIndex < 0 && !requestedVariantId && !requestedVariantLabel) {
      variantIndex = genericVariants.findIndex((variant) => (
        isJsonObject(variant) && typeof variant.price === "number" && variant.price === item.unitPrice
      ));
      if (variantIndex < 0) variantIndex = 0;
    }
    if (variantIndex < 0) {
      throw new InventoryUpdateError(`Вариант «${requestedVariantLabel || requestedVariantId}» товара «${item.name}» больше не найден.`);
    }

    const selectedVariant = genericVariants[variantIndex];
    if (!isJsonObject(selectedVariant)) {
      throw new InventoryUpdateError(`У товара «${item.name}» указан некорректный вариант.`);
    }
    const variantLabel = typeof selectedVariant.label === "string" ? selectedVariant.label : requestedVariantLabel;
    const currentVariantStock = selectedVariant.stock;
    if (currentVariantStock === undefined) {
      return { deductedQuantity: 0, productId: product.id, variant: variantLabel || null };
    }
    if (typeof currentVariantStock !== "number" || !Number.isInteger(currentVariantStock) || currentVariantStock < 0) {
      throw new InventoryUpdateError(`У варианта «${variantLabel}» товара «${item.name}» некорректный остаток.`);
    }
    if (quantityDelta < 0 && -quantityDelta > currentVariantStock) {
      throw new InventoryUpdateError(`Недостаточно товара «${item.name}» (${variantLabel}): доступно ${currentVariantStock}, в заказе ${-quantityDelta}.`);
    }

    const nextStock = currentVariantStock + quantityDelta;
    if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
      throw new InventoryUpdateError(`Невозможно обновить остаток варианта «${variantLabel}» товара «${item.name}».`);
    }
    const nextVariants = genericVariants.map((variant, index) => (
      index === variantIndex && isJsonObject(variant)
        ? { ...variant, stock: nextStock }
        : variant
    ));
    const allStocksTracked = nextVariants.every((variant) => (
      isJsonObject(variant) && typeof variant.stock === "number" && Number.isInteger(variant.stock)
    ));
    const totalStock = allStocksTracked
      ? nextVariants.reduce<number>((total, variant) => total + (isJsonObject(variant) ? Number(variant.stock) : 0), 0)
      : null;
    if (totalStock !== null && !Number.isSafeInteger(totalStock)) {
      throw new InventoryUpdateError(`Некорректный общий остаток товара «${item.name}».`);
    }

    await transaction.product.update({
      where: { id: product.id },
      data: {
        variants: nextVariants as Prisma.InputJsonValue,
        ...(totalStock === null ? {} : { stock: totalStock, stockQuantity: totalStock }),
      },
    });
    return {
      deductedQuantity: quantityDelta < 0 ? currentVariantStock - nextStock : 0,
      productId: product.id,
      variant: variantLabel || null,
    };
  }

  const variants = Array.isArray(product.powerVariants) ? product.powerVariants : [];

  if (variants.length > 0) {
    const requestedVariant = item.variantId ?? item.variant;
    let variantIndex: number;
    if (requestedVariant) {
      const matchingIndexes = variants.flatMap((variant, index) =>
        isJsonObject(variant)
          && typeof variant.power === "string"
          && normalizeText(variant.power) === normalizeText(requestedVariant)
          ? [index]
          : [],
      );
      if (matchingIndexes.length === 0) {
        throw new InventoryUpdateError(`Вариант «${requestedVariant}» товара «${item.name}» больше не найден.`);
      }
      if (matchingIndexes.length > 1) {
        throw new InventoryUpdateError(`Вариант «${requestedVariant}» товара «${item.name}» неоднозначен.`);
      }
      variantIndex = matchingIndexes[0];
    } else {
      const matchingAvailablePriceIndex = variants.findIndex((variant) => (
        isJsonObject(variant)
        && typeof variant.price === "number"
        && variant.price === item.unitPrice
        && typeof variant.stockQuantity === "number"
        && variant.stockQuantity > 0
      ));
      const firstInStockIndex = variants.findIndex((variant) => (
        isJsonObject(variant)
        && typeof variant.stockQuantity === "number"
        && variant.stockQuantity > 0
      ));
      const matchingPriceIndex = variants.findIndex((variant) => (
        isJsonObject(variant)
        && typeof variant.price === "number"
        && variant.price === item.unitPrice
      ));
      variantIndex = matchingAvailablePriceIndex >= 0
        ? matchingAvailablePriceIndex
        : firstInStockIndex >= 0
          ? firstInStockIndex
          : matchingPriceIndex >= 0
            ? matchingPriceIndex
            : 0;
    }

    const selectedVariant = variants[variantIndex];
    if (!isJsonObject(selectedVariant) || typeof selectedVariant.power !== "string" || !selectedVariant.power.trim()) {
      throw new InventoryUpdateError(`У товара «${item.name}» указан вариант без названия.`);
    }
    const currentVariantStock = isJsonObject(selectedVariant) ? selectedVariant.stockQuantity : undefined;
    if (typeof currentVariantStock !== "number" || !Number.isInteger(currentVariantStock)) {
      throw new InventoryUpdateError(`У варианта «${selectedVariant.power}» товара «${item.name}» некорректный остаток.`);
    }
    if (currentVariantStock < 0 || (quantityDelta < 0 && -quantityDelta > currentVariantStock)) {
      throw new InventoryUpdateError(`Недостаточно товара «${item.name}» (${selectedVariant.power}): доступно ${Math.max(0, currentVariantStock)}, в заказе ${-quantityDelta}.`);
    }

    const currentStock = currentVariantStock;
    const nextStock = currentStock + quantityDelta;
    if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
      throw new InventoryUpdateError(`Невозможно обновить остаток варианта «${selectedVariant.power}» товара «${item.name}».`);
    }
    const nextVariants = variants.map((variant, index) => (
      index === variantIndex && isJsonObject(variant)
        ? { ...variant, stockQuantity: nextStock }
        : variant
    ));
    const totalStock = nextVariants.reduce<number>((total, variant) => {
      if (!isJsonObject(variant) || typeof variant.stockQuantity !== "number" || !Number.isInteger(variant.stockQuantity)) {
        throw new InventoryUpdateError(`У товара «${item.name}» найден вариант с некорректным остатком.`);
      }
      return total + variant.stockQuantity;
    }, 0);
    if (!Number.isSafeInteger(totalStock)) {
      throw new InventoryUpdateError(`Некорректный общий остаток товара «${item.name}».`);
    }

    await transaction.product.update({
      where: { id: product.id },
      data: {
        powerVariants: nextVariants as Prisma.InputJsonValue,
        stock: totalStock,
        stockQuantity: totalStock,
      },
    });
    return {
      deductedQuantity: quantityDelta < 0 ? currentStock - nextStock : 0,
      productId: product.id,
      variant: selectedVariant.power,
    };
  }

  if (item.variantId || item.variant) {
    throw new InventoryUpdateError(`Вариант «${item.variant ?? item.variantId}» товара «${item.name}» больше не найден.`);
  }
  const currentStock = product.stockQuantity ?? product.stock;
  if (!Number.isInteger(currentStock) || currentStock < 0 || (quantityDelta < 0 && -quantityDelta > currentStock)) {
    throw new InventoryUpdateError(`Недостаточно товара «${item.name}»: доступно ${Math.max(0, currentStock)}, в заказе ${-quantityDelta}.`);
  }
  const nextStock = currentStock + quantityDelta;
  if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
    throw new InventoryUpdateError(`Невозможно обновить остаток товара «${item.name}».`);
  }
  await transaction.product.update({
    where: { id: product.id },
    data: { stock: nextStock, stockQuantity: nextStock },
  });
  return {
    deductedQuantity: quantityDelta < 0 ? currentStock - nextStock : 0,
    productId: product.id,
    variant: null,
  };
}

async function adjustOrderInventory(
  transaction: Prisma.TransactionClient,
  items: InventoryOrderItem[],
  operation: "deduct" | "restore",
): Promise<InventoryAdjustment[]> {
  const adjustments: InventoryAdjustment[] = [];
  for (const item of items) {
    if (operation === "deduct") {
      adjustments.push(await adjustProductStock(transaction, item, -item.quantity));
      continue;
    }

    const deducted = item.inventoryDeducted ?? item.quantity;
    if (!Number.isInteger(deducted) || deducted < 0) {
      throw new InventoryUpdateError(`У товара «${item.name}» некорректно указано списанное количество.`);
    }
    if (deducted > 0) await adjustProductStock(transaction, item, deducted);
    adjustments.push({ deductedQuantity: 0, productId: item.productId ?? "", variant: item.variant });
  }
  return adjustments;
}

async function updateOrderIfStatus(
  transaction: Prisma.TransactionClient,
  orderId: string,
  expectedStatus: OrderStatus,
  data: Prisma.OrderUpdateManyMutationInput,
) {
  const result = await transaction.order.updateMany({
    where: { id: orderId, status: expectedStatus },
    data,
  });
  if (result.count !== 1) {
    throw new OrderConflictError("Статус заказа изменился параллельно. Обновите страницу и повторите действие.");
  }

  const order = await transaction.order.findUnique({ where: { id: orderId } });
  if (!order) throw new OrderNotFoundError("Заказ не найден.");
  return order;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const unauthorized = await requireAdminSession(request);
  if (unauthorized) return unauthorized;

  const { id } = await params;
  if (!/^[\da-f]{24}$/i.test(id)) {
    return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });
  }

  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Укажите статус заказа." }, { status: 400 });
    }

    const status = (body as Record<string, unknown>).status;
    if (!isOrderStatus(status)) {
      return NextResponse.json({ error: "Недопустимый статус заказа." }, { status: 400 });
    }

    const order = await prisma.$transaction(async (transaction) => {
      const currentOrder = await transaction.order.findUnique({ where: { id } });
      if (!currentOrder) throw new OrderNotFoundError("Заказ не найден.");
      if (currentOrder.status === status) return currentOrder;

      if (status === "COMPLETED") {
        const adjustments = await adjustOrderInventory(transaction, currentOrder.items, "deduct");
        return updateOrderIfStatus(transaction, currentOrder.id, currentOrder.status, {
          status,
          items: currentOrder.items.map((item, index) => ({
            ...item,
            productId: adjustments[index].productId,
            variant: adjustments[index].variant,
            inventoryDeducted: adjustments[index].deductedQuantity,
          })),
        });
      }

      if (currentOrder.status === "COMPLETED") {
        await adjustOrderInventory(transaction, currentOrder.items, "restore");
        return updateOrderIfStatus(transaction, currentOrder.id, currentOrder.status, {
          status,
          items: currentOrder.items.map((item) => ({
            ...item,
            inventoryDeducted: null,
          })),
        });
      }

      return updateOrderIfStatus(transaction, currentOrder.id, currentOrder.status, { status });
    });
    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Тело запроса должно содержать корректный JSON." }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });
    }
    if (error instanceof OrderNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof OrderConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof InventoryUpdateError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Заказ или остаток товара изменились параллельно. Обновите страницу и повторите действие." },
        { status: 409 },
      );
    }
    console.error("Failed to update order status", error);
    return NextResponse.json({ error: "Не удалось изменить статус заказа." }, { status: 500 });
  }
}
