import prices from "@zoonk/brand-prices/messages/en.po";
import dashboard from "@zoonk/dashboard/messages/en.po";
import learn from "@zoonk/learn/messages/en.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/en.po";
import player from "@zoonk/player/messages/en.po";
import site from "../../../messages/en.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
