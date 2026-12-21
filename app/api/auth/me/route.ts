import { NextResponse } from "next/server";
import { clearUserSessionCookie, getUserSession } from "@/src/lib/user-auth";

export async function GET(request: Request) {
  try {
    const session = await getUserSession(request);
    if (!session) {
      const response = NextResponse.json({ user: null });
      clearUserSessionCookie(response);
      return response;
    }

    return NextResponse.json({ user: session.user });
  } catch (error) {
    console.error("Failed to load user session", error);
    return NextResponse.json({ error: "Не удалось проверить вход." }, { status: 500 });
  }
}
