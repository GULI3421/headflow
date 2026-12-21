import { Prisma, UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { normalizePhone, validatePhone } from "@/lib/phone";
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
      return NextResponse.json({ error: "Проверьте данные формы." }, { status: 400 });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || name.length > 120) {
      return NextResponse.json({ error: "Укажите имя (не более 120 символов)." }, { status: 400 });
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Укажите корректный email." }, { status: 400 });
    }
    if (body.phone !== undefined && typeof body.phone !== "string") {
      return NextResponse.json({ error: "Проверьте номер телефона." }, { status: 400 });
    }
    const phoneError = phone ? validatePhone(phone) : null;
    if (phoneError) {
      return NextResponse.json({ error: phoneError }, { status: 400 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: "Пароль должен содержать от 8 до 128 символов." }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });
    }

    const passwordHash = await hash(password, 12);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone ? normalizePhone(phone) : null,
        passwordHash,
        role: UserRole.USER,
      },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    });

    const { token, expiresAt } = await createUserSession(user.id);
    const response = NextResponse.json({ user }, { status: 201 });
    setUserSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Тело запроса содержит некорректный JSON." }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });
    }
    console.error("User registration failed", error);
    return NextResponse.json({ error: "Не удалось создать аккаунт." }, { status: 500 });
  }
}
