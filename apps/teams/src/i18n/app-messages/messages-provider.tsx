import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps } from "react";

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
