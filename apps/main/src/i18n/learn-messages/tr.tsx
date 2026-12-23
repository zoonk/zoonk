import learn from "@zoonk/learn/messages/tr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/tr.po";
import player from "@zoonk/player/messages/tr.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/tr.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesTr({
  children,
  timeZone,
}: {
  children: React.ReactNode;
  timeZone: string;
}) {
  return (
    <NextIntlClientProvider locale="tr" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
