import { NextResponse } from "next/server";
import { requireAdminSession } from "@/src/lib/admin-api-auth";
import { prisma } from "@/src/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request) {
  const unauthorized = await requireAdminSession(request);
  if (unauthorized) return unauthorized;

  try {
    const [products, completedOrders] = await Promise.all([
      prisma.product.findMany({ select: { id: true, title_ru: true, stock: true, stockQuantity: true, initialStock: true, variants: true, powerVariants: true } }),
      prisma.order.findMany({ where: { status: "COMPLETED" }, select: { orderNumber: true, items: true } }),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const productsByName = new Map<string, typeof products>();
    for (const product of products) {
      const key = product.title_ru.trim().toLocaleLowerCase("ru");
      productsByName.set(key, [...(productsByName.get(key) ?? []), product]);
    }
    const soldByProduct = new Map<string, number>();
    const soldByVariant = new Map<string, number>();
    const warnings = new Set<string>();
    for (const order of completedOrders) {
      for (const item of order.items) {
        const quantity = Number(item.inventoryDeducted ?? item.quantity);
        if (!Number.isSafeInteger(quantity) || quantity < 0) {
          warnings.add(`Заказ ${order.orderNumber}: некорректное списание товара «${item.name}».`);
          continue;
        }
        if (quantity === 0) continue;

        const matchingProducts = item.productId
          ? [productsById.get(item.productId)].filter((product) => product !== undefined)
          : productsByName.get(item.name.trim().toLocaleLowerCase("ru")) ?? [];
        if (matchingProducts.length !== 1) {
          warnings.add(
            matchingProducts.length === 0
              ? `Заказ ${order.orderNumber}: товар «${item.name}» не найден для расчёта истории остатков.`
              : `Заказ ${order.orderNumber}: товар «${item.name}» неоднозначен; невозможно точно восстановить списание.`,
          );
          continue;
        }

        const productId = matchingProducts[0].id;
        soldByProduct.set(productId, (soldByProduct.get(productId) ?? 0) + quantity);
        for (const variantRef of new Set([item.variantId, item.variant].filter((value): value is string => Boolean(value?.trim())))) {
          const variantKey = `${productId}:${variantRef.trim().toLocaleLowerCase("ru")}`;
          soldByVariant.set(variantKey, (soldByVariant.get(variantKey) ?? 0) + quantity);
        }
      }
    }

    const summaries = products.map((product) => {
      const remaining = Math.max(0, Number(product.stockQuantity ?? product.stock) || 0);
      const sold = soldByProduct.get(product.id) ?? 0;
      const initial = product.initialStock == null ? remaining + sold : Math.max(remaining, product.initialStock);
      const variants = (Array.isArray(product.variants) && product.variants.length ? product.variants : Array.isArray(product.powerVariants) ? product.powerVariants : [])
        .flatMap((variant) => {
          if (!record(variant)) return [];
          const label = String(variant.label ?? variant.power ?? "Вариант");
          const key = `${product.id}:${String(variant.id ?? variant.power ?? label).trim().toLocaleLowerCase("ru")}`;
          const altKey = `${product.id}:${label.trim().toLocaleLowerCase("ru")}`;
          const variantSold = soldByVariant.get(key) ?? soldByVariant.get(altKey) ?? 0;
          const variantRemaining = Math.max(0, Number(variant.stock ?? variant.stockQuantity) || 0);
          const variantInitial = variant.initialStock;
          return [{
            label,
            remaining: variantRemaining,
            initial: typeof variantInitial === "number" && Number.isFinite(variantInitial)
              ? Math.max(variantRemaining, variantInitial)
              : variantRemaining + variantSold,
            sold: variantSold,
          }];
        });
      return { id: product.id, title: product.title_ru, remaining, initial, sold, variants };
    });
    return NextResponse.json({ products: summaries, warnings: [...warnings] });
  } catch (error) {
    console.error("Failed to load inventory summary", error);
    return NextResponse.json({ error: "Не удалось загрузить сводку остатков." }, { status: 500 });
  }
}
