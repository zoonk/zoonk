import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { ReturnToZoonk } from "@/components/return-to-zoonk";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Buddy } from "@zoonk/ui/components/buddy";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/**
 * A screen whose only way on is Zoonk itself: the buddy puzzled, as on Main's not-found page, what
 * happened in one line, and Open Zoonk. This app doesn't know the visitor's buddy, so it's the default.
 */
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
      <Buddy
        beltColor="white"
        className="self-start [--buddy-height:8rem]"
        energy={null}
        expression="think"
        fit="ink"
        glasses={DEFAULT_BUDDY.glasses}
        kind={DEFAULT_BUDDY.kind}
      />
      <AuthHeader className="w-full items-start pb-8 text-start">
        <AuthTitle>{title}</AuthTitle>
        <AuthDescription>{description}</AuthDescription>
      </AuthHeader>
    </AuthFrame>
  );
}
