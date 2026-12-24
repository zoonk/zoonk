import { type SupportedLocale } from "@zoonk/utils/locale";

const OWN_ADDRESS: Partial<Record<SupportedLocale, string>> = {
  es: "contacto@zoonk.com",
  pt: "contato@zoonk.com",
};

export function getContactHref(locale: SupportedLocale): string {
  const subject = encodeURIComponent("Zoonk for Teams");
  return `mailto:${OWN_ADDRESS[locale] ?? "hello@zoonk.com"}?subject=${subject}`;
}
