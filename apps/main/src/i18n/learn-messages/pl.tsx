import learn from "@zoonk/learn/messages/pl.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/pl.po";
import player from "@zoonk/player/messages/pl.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/pl.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesPl({
  children,
  timeZone,
}: {
  children: React.ReactNode;
  timeZone: string;
}) {
  return (
    <NextIntlClientProvider locale="pl" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
