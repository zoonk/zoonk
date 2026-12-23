import prices from "@zoonk/brand-prices/messages/ko.po";
import dashboard from "@zoonk/dashboard/messages/ko.po";
import learn from "@zoonk/learn/messages/ko.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/ko.po";
import player from "@zoonk/player/messages/ko.po";
import site from "../../../messages/ko.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, dashboard, site),
);
