import prices from "@zoonk/company-prices/messages/pl.po";
import editor from "@zoonk/editor/messages/pl.po";
import learn from "@zoonk/learn/messages/pl.po";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/pl.po";
import player from "@zoonk/player/messages/pl.po";
import team from "../../../messages/pl.po";

export const Messages = createMessagesProvider(player, learn, learnerWeb, prices, editor, team);
