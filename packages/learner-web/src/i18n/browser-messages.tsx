import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { type createMessagesProvider } from "./messages-provider";

type MessagesProvider = React.ComponentType<
  React.ComponentProps<ReturnType<typeof createMessagesProvider>>
>;

/**
 * The words screens need in the browser, in one script it keeps, instead of inside every page. Each
 * provider is the app's own `dynamic` import: imported statically, every language would load on every page.
 */
export function createBrowserMessages(providers: Record<SupportedLocale, MessagesProvider>) {
  return function BrowserMessages({
    children,
    locale,
  }: {
    children: React.ReactNode;
    locale: SupportedLocale;
  }) {
    const Provider = providers[locale];
    return <Provider locale={getFormattingLocale(locale)}>{children}</Provider>;
  };
}
