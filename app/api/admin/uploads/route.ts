import { NextResponse } from "next/server";
import { requireAdminSession } from "@/src/lib/admin-api-auth";

export const runtime = "nodejs";

function publicUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminSession(request);
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json() as { url?: unknown };
    const url = publicUrl(body.url);
    if (!url) {
      return NextResponse.json({ error: "Укажите корректный публичный HTTPS URL изображения." }, { status: 400 });
    }
    return NextResponse.json({ url }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Передайте URL изображения в формате JSON." }, { status: 400 });
  }
}
