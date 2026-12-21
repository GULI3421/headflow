import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";

export const userSessionCookie = "heatflow_user_session";
const sessionDurationSeconds = 60 * 60 * 24 * 30;

export function getUserSessionToken(request: Request) {
  const token = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${userSessionCookie}=`))
    ?.slice(userSessionCookie.length + 1);

  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export function hashUserSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getUserSession(request: Request) {
  const token = getUserSessionToken(request);
  if (!token) return null;

  const session = await prisma.userSession.findUnique({
    where: { tokenHash: hashUserSessionToken(token) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await prisma.userSession.delete({ where: { id: session.id } });
    return null;
  }

  return session;
}

export async function createUserSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionDurationSeconds * 1000);

  await prisma.userSession.create({
    data: { tokenHash: hashUserSessionToken(token), userId, expiresAt },
  });

  return { token, expiresAt };
}

export function setUserSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set(userSessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearUserSessionCookie(response: NextResponse) {
  response.cookies.delete(userSessionCookie);
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
