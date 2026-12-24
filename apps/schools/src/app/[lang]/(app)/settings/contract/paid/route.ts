import { settlePayment } from "@zoonk/core/schools/billing/get-bill";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getBaseUrl } from "@zoonk/utils/origin";
import { isUuid } from "@zoonk/utils/uuid";
import { type NextRequest, NextResponse } from "next/server";

/** Where Stripe sends someone who just paid. The school is named, since another may be open elsewhere. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/settings/contract/paid">,
) {
  const { lang } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const schoolId = request.nextUrl.searchParams.get("school");

  if (isUuid(schoolId)) {
    await settlePayment({ schoolId });
  }

  return NextResponse.redirect(
    new URL(getPathname({ href: "/settings/contract", locale }), getBaseUrl()),
  );
}
