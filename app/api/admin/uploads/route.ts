import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdminSession } from "@/src/lib/admin-api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const imageTypes: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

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
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Выберите файл изображения." }, { status: 400 });
      }

      const extension = imageTypes[file.type];
      if (!extension) {
        return NextResponse.json({ error: "Разрешены изображения JPG, PNG, WebP, GIF и AVIF." }, { status: 400 });
      }
      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "Размер изображения должен быть до 10 МБ." }, { status: 400 });
      }

      const bytes = Buffer.from(await file.arrayBuffer());
      const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isPng = bytes.length >= 8
        && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
      const isGif = bytes.subarray(0, 6).toString().startsWith("GIF");
      const isWebp = bytes.subarray(0, 4).toString() === "RIFF"
        && bytes.subarray(8, 12).toString() === "WEBP";
      const isAvif = bytes.subarray(4, 12).toString().includes("ftyp");
      if (!isJpeg && !isPng && !isGif && !isWebp && !isAvif) {
        return NextResponse.json({ error: "Содержимое файла не соответствует формату изображения." }, { status: 400 });
      }

      const uploadDirectory = path.join(process.cwd(), "public", "uploads");
      await mkdir(uploadDirectory, { recursive: true });
      const filename = `${randomUUID()}${extension}`;
      await writeFile(path.join(uploadDirectory, filename), bytes, { flag: "wx" });
      return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
    }

    const body = await request.json() as { url?: unknown };
    const url = publicUrl(body.url);
    if (!url) {
      return NextResponse.json({ error: "Укажите корректный публичный HTTPS URL изображения." }, { status: 400 });
    }
    return NextResponse.json({ url }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Не удалось обработать изображение." }, { status: 400 });
  }
}
