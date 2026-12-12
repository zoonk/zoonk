import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { ReturnToZoonk } from "@/components/return-to-zoonk";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** A screen whose only way on is Zoonk itself: what happened, in one line, and Open Zoonk. */
export async function OpenZoonkScreen({
  description,
  locale,
  title,
}: {
  description: string;
  locale?: SupportedLocale;
  title: string;
}) {
  const t = await getExtracted(locale ? { locale } : undefined);

  return (
    <AuthFrame
      appUrl={MAIN_URL}
      footer={<ReturnToZoonk href={MAIN_URL}>{t("Open Zoonk")}</ReturnToZoonk>}
      locale={locale}
    >
      <AuthHeader className="w-full items-start pb-8 text-start">
        <AuthTitle>{title}</AuthTitle>
        <AuthDescription>{description}</AuthDescription>
      </AuthHeader>
    </AuthFrame>
  );
}
