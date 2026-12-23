import prices from "@zoonk/brand-prices/messages/tr.po";
import dashboard from "@zoonk/dashboard/messages/tr.po";
import learn from "@zoonk/learn/messages/tr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/tr.po";
import player from "@zoonk/player/messages/tr.po";
import site from "../../../messages/tr.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
