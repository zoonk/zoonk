import learn from "@zoonk/learn/messages/fr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/fr.po";
import player from "@zoonk/player/messages/fr.po";
import { NextIntlClientProvider } from "next-intl";
import app from "../../../messages/fr.po";

const messages = mergeMessages(player, learn, learnerWeb, app);

export function LearnMessagesFr({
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
