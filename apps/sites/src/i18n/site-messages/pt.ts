import prices from "@zoonk/brand-prices/messages/pt.po";
import dashboard from "@zoonk/dashboard/messages/pt.po";
import learn from "@zoonk/learn/messages/pt.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/pt.po";
import player from "@zoonk/player/messages/pt.po";
import site from "../../../messages/pt.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
