import learn from "@zoonk/learn/messages/ja.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/ja.po";
import player from "@zoonk/player/messages/ja.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/ja.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesJa({
  children,
  timeZone,
}: {
  children: React.ReactNode;
  timeZone: string;
}) {
  return (
    <NextIntlClientProvider locale="ja" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
