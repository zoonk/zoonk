import learn from "@zoonk/learn/messages/ko.po";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/ko.po";
import player from "@zoonk/player/messages/ko.po";
import app from "../../../messages/ko.po";

export const Messages = createMessagesProvider(player, learn, learnerWeb, app);
