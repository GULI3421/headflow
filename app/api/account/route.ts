import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { getUserSession } from "@/src/lib/user-auth";

export async function GET(request: Request) {
  try {
    const session = await getUserSession(request);
    if (!session) {
      return NextResponse.json({ error: "Войдите, чтобы открыть личный кабинет." }, { status: 401 });
    }

    const [orders, estimates] = await Promise.all([
      prisma.order.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { orderNumber: true, createdAt: true, status: true, totalAmount: true, items: true },
      }),
      prisma.calculatorEstimate.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, createdAt: true, status: true, totalAmount: true, phone: true },
      }),
    ]);

    return NextResponse.json({ user: session.user, orders, estimates });
  } catch (error) {
    console.error("Failed to load user account", error);
    return NextResponse.json({ error: "Не удалось загрузить личный кабинет." }, { status: 500 });
  }
}
