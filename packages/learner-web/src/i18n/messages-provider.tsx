import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps, type ComponentType } from "react";

type Props = { children: React.ReactNode; locale: string };

export function createMessagesProvider(
  messages: ComponentProps<typeof NextIntlClientProvider>["messages"],
) {
  return function MessagesProvider({ children, locale }: Props) {
    return (
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    );
  };
}

/** Gives screens their words in the browser from one script it keeps, instead of inside every page. */
export function createLanguageMessages(providers: Record<SupportedLocale, ComponentType<Props>>) {
  return function LanguageMessages({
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
