import learn from "@zoonk/learn/messages/en.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/en.po";
import player from "@zoonk/player/messages/en.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/en.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesEn({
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
