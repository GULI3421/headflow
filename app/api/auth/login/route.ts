import { compare } from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { createUserSession, isSameOriginRequest, setUserSessionCookie } from "@/src/lib/user-auth";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Запрос отклонён." }, { status: 403 });
  }

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      return NextResponse.json({ error: "Проверьте email и пароль." }, { status: 400 });
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || email.length > 254 || !password || password.length > 128) {
      return NextResponse.json({ error: "Проверьте email и пароль." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await compare(password, user.passwordHash))) {
      return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
    }

    const { token, expiresAt } = await createUserSession(user.id);
    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
    setUserSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Тело запроса содержит некорректный JSON." }, { status: 400 });
    }
    console.error("User login failed", error);
    return NextResponse.json({ error: "Не удалось выполнить вход." }, { status: 500 });
  }
}
