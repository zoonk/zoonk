import { auth } from "@zoonk/auth";
import { toNextJsHandler } from "@zoonk/auth/next";
import { type NextRequest } from "next/server";

const { GET: readSession, POST: endSession } = toNextJsHandler(auth);

function missing() {
  return new Response(null, { status: 404 });
}

/** People sign in on Zoonk's own address and come back with a one-time token, so nothing else is open here. */
export function GET(request: NextRequest) {
  return request.nextUrl.pathname === "/api/auth/get-session" ? readSession(request) : missing();
}

export function POST(request: NextRequest) {
  return request.nextUrl.pathname === "/api/auth/sign-out" ? endSession(request) : missing();
}
