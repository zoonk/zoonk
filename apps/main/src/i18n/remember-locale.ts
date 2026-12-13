import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";

/** Safari can purge script-written cookies early. The footer navigates as soon as the link opens. */
export async function rememberLocale(locale: SupportedLocale): Promise<void> {
  await safeAsync(() =>
    fetch("/api/locale", {
      headers: { "X-Zoonk-Locale": locale },
      keepalive: true,
      method: "POST",
    }),
  );
}
