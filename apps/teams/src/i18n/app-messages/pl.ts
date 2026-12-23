import prices from "@zoonk/company-prices/messages/pl.po";
import editor from "@zoonk/editor/messages/pl.po";
import learn from "@zoonk/learn/messages/pl.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/pl.po";
import player from "@zoonk/player/messages/pl.po";
import team from "../../../messages/pl.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(
  mergeMessages(player, learn, learnerWeb, prices, editor, team),
);
