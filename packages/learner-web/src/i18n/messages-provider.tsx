import { NextIntlClientProvider } from "next-intl";
import { mergeMessages } from "./merge-messages";

/** One language's words for the browser, from every catalog its screens read, the app's own last. */
export function createMessagesProvider(...catalogs: Parameters<typeof mergeMessages>) {
  const messages = mergeMessages(...catalogs);

  return function MessagesProvider({
    children,
    locale,
  }: {
    children: React.ReactNode;
    locale: string;
  }) {
    return (
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  };
}
