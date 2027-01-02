import prices from "@zoonk/company-prices/messages/fr.po";
import editor from "@zoonk/editor/messages/fr.po";
import learn from "@zoonk/learn/messages/fr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/fr.po";
import player from "@zoonk/player/messages/fr.po";
import site from "../../../messages/fr.po";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, site),
);
