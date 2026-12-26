import prices from "@zoonk/company-prices/messages/ja.po";
import editor from "@zoonk/editor/messages/ja.po";
import learn from "@zoonk/learn/messages/ja.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/ja.po";
import player from "@zoonk/player/messages/ja.po";
import team from "../../../messages/ja.po";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, team),
);
