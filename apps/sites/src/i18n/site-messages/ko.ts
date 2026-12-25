import prices from "@zoonk/company-prices/messages/ko.po";
import editor from "@zoonk/editor/messages/ko.po";
import learn from "@zoonk/learn/messages/ko.po";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/ko.po";
import player from "@zoonk/player/messages/ko.po";
import site from "../../../messages/ko.po";

export const Messages = createMessagesProvider(player, learn, learnerWeb, prices, editor, site);
