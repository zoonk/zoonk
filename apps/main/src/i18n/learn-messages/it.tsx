import learn from "@zoonk/learn/messages/it.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/it.po";
import player from "@zoonk/player/messages/it.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/it.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesIt({
  children,
  timeZone,
}: {
  children: React.ReactNode;
  timeZone: string;
}) {
  return (
    <NextIntlClientProvider locale="it" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
