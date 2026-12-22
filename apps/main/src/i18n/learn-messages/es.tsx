import learn from "@zoonk/learn/messages/es.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/es.po";
import player from "@zoonk/player/messages/es.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/es.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesEs({
  children,
  locale,
  timeZone,
}: {
  children: React.ReactNode;
  locale: string;
  timeZone: string;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
