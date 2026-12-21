import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import {
  clearUserSessionCookie,
  hashUserSessionToken,
  getUserSessionToken,
  isSameOriginRequest,
} from "@/src/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Запрос отклонён." }, { status: 403 });
  }

  try {
    const token = getUserSessionToken(request);
    if (token) {
      await prisma.userSession.deleteMany({ where: { tokenHash: hashUserSessionToken(token) } });
    }

    const response = NextResponse.json({ success: true });
    clearUserSessionCookie(response);
    return response;
  } catch (error) {
    console.error("User logout failed", error);
    return NextResponse.json({ error: "Не удалось завершить сеанс." }, { status: 500 });
  }
}
