import prices from "@zoonk/company-prices/messages/en.po";
import editor from "@zoonk/editor/messages/en.po";
import learn from "@zoonk/learn/messages/en.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/en.po";
import player from "@zoonk/player/messages/en.po";
import team from "../../../messages/en.po";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, team),
);
