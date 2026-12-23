import { type SupportedLocale } from "@zoonk/utils/locale";

const OWN_ADDRESS: Partial<Record<SupportedLocale, string>> = {
  es: "contacto@zoonk.com",
  pt: "contato@zoonk.com",
};

/** Opens an email to us, at the address that reads the visitor's language. */
export function getContactHref(locale: SupportedLocale): string {
  const subject = encodeURIComponent("Zoonk for Teams");
  return `mailto:${OWN_ADDRESS[locale] ?? "hello@zoonk.com"}?subject=${subject}`;
}
