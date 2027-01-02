import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { startAppLogin } from "@zoonk/learner-web/api/login-route";
import { type NextRequest } from "next/server";

export function GET(request: NextRequest, { params }: RouteContext<"/[lang]/login">) {
  return startAppLogin({ home: MY_COMPANY_PATH, params, request });
}
