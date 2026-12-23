import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import { CharactersLeftWords } from "./characters-left-words";
import { InlineMessagesProvider } from "./inline-messages-provider";
import { LearnMessages } from "./learn-messages/learn-messages";
import { type ClientMessageScope, getClientMessages } from "./messages";

/**
 * `learn` is a static script. A nested route's inline catalog adds its own namespaces to the shell.
 */
export async function ClientMessagesProvider({
  children,
  scope,
}: {
  children: React.ReactNode;
  scope: "learn" | ClientMessageScope;
}) {
  const locale = await getAppLocale();

  if (scope === "learn") {
    return <LearnMessages locale={locale}>{children}</LearnMessages>;
  }

  const messages = await getClientMessages(locale, scope);

  if (scope === "shell") {
    return (
      <NextIntlClientProvider messages={messages}>
        <CharactersLeftWords>{children}</CharactersLeftWords>
      </NextIntlClientProvider>
    );
  }

  if (scope === "notFound") {
    return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
  }

  return (
    <InlineMessagesProvider locale={getFormattingLocale(locale)} messages={messages}>
      {children}
    </InlineMessagesProvider>
  );
}
