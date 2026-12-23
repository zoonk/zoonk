import prices from "@zoonk/brand-prices/messages/pl.po";
import dashboard from "@zoonk/dashboard/messages/pl.po";
import learn from "@zoonk/learn/messages/pl.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/pl.po";
import player from "@zoonk/player/messages/pl.po";
import site from "../../../messages/pl.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
