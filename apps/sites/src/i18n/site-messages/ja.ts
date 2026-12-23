import prices from "@zoonk/brand-prices/messages/ja.po";
import dashboard from "@zoonk/dashboard/messages/ja.po";
import learn from "@zoonk/learn/messages/ja.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/ja.po";
import player from "@zoonk/player/messages/ja.po";
import site from "../../../messages/ja.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
