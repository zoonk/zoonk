import prices from "@zoonk/company-prices/messages/de.po";
import editor from "@zoonk/editor/messages/de.po";
import learn from "@zoonk/learn/messages/de.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/de.po";
import player from "@zoonk/player/messages/de.po";
import site from "../../../messages/de.po";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, site),
);
