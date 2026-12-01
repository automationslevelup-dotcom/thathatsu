import { NextResponse } from "next/server";
import { checkCredentials, createToken, COOKIE_NAME, COOKIE_MAX_AGE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_SECRET) {
    console.error("[admin/login] Missing ADMIN_USERNAME, ADMIN_PASSWORD or ADMIN_SECRET environment variable");
    return NextResponse.json({ error: "Admin login is not configured. Add ADMIN_USERNAME, ADMIN_PASSWORD and ADMIN_SECRET in Vercel Environment Variables, then redeploy." }, { status: 500 });
  }
  let body: { username?: string; password?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* ignore */
  }
  if (!body.username || !body.password || !checkCredentials(body.username, body.password)) {
    return NextResponse.json({ error: "Incorrect username or password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, createToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
