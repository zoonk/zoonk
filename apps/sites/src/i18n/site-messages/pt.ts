import prices from "@zoonk/company-prices/messages/pt.po";
import editor from "@zoonk/editor/messages/pt.po";
import learn from "@zoonk/learn/messages/pt.po";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/pt.po";
import player from "@zoonk/player/messages/pt.po";
import site from "../../../messages/pt.po";

export const Messages = createMessagesProvider(player, learn, learnerWeb, prices, editor, site);
