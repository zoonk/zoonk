import { startAppLogin } from "@zoonk/learner-web/api/login-route";
import { type NextRequest } from "next/server";

export function GET(request: NextRequest, { params }: RouteContext<"/[lang]/login">) {
  return startAppLogin({ home: "/today", params, request });
}
