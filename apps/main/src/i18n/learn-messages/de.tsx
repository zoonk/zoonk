import learn from "@zoonk/learn/messages/de.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/de.po";
import player from "@zoonk/player/messages/de.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/de.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesDe({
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
