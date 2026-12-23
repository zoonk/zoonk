import prices from "@zoonk/company-prices/messages/de.po";
import editor from "@zoonk/editor/messages/de.po";
import learn from "@zoonk/learn/messages/de.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/de.po";
import player from "@zoonk/player/messages/de.po";
import team from "../../../messages/de.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, team),
);
