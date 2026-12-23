import prices from "@zoonk/brand-prices/messages/es.po";
import dashboard from "@zoonk/dashboard/messages/es.po";
import learn from "@zoonk/learn/messages/es.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/es.po";
import player from "@zoonk/player/messages/es.po";
import site from "../../../messages/es.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
