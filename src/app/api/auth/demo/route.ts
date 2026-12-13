import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  DEMO_VIEWER_EMAIL,
  DEMO_VIEWER_PASSWORD,
  isDemoMode,
} from "@/lib/demo/mock-store";

export async function POST(request: NextRequest) {
  if (!isDemoMode()) {
    return NextResponse.json(
      { success: false, error: { message: "Demo mode is disabled." } },
      { status: 403 }
    );
  }

  let body: { email?: string; password?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Invalid JSON." } },
      { status: 400 }
    );
  }

  const email = body.email?.trim().toLowerCase();
  const password = body.password || "";

  let sessionRole: "super_admin" | "viewer" | null = null;
  if (email === DEMO_EMAIL && password === DEMO_PASSWORD) {
    sessionRole = "super_admin";
  } else if (email === DEMO_VIEWER_EMAIL && password === DEMO_VIEWER_PASSWORD) {
    sessionRole = "viewer";
  }

  if (!sessionRole) {
    return NextResponse.json(
      { success: false, error: { message: "Invalid demo credentials." } },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ success: true, role: sessionRole });
  res.cookies.set("ctop_demo_session", sessionRole, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("ctop_demo_session");
  return res;
}
