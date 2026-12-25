import prices from "@zoonk/company-prices/messages/pl.po";
import editor from "@zoonk/editor/messages/pl.po";
import learn from "@zoonk/learn/messages/pl.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/pl.po";
import player from "@zoonk/player/messages/pl.po";
import site from "../../../messages/pl.po";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, site),
);
