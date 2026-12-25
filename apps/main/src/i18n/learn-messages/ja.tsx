import learn from "@zoonk/learn/messages/ja.po";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/ja.po";
import player from "@zoonk/player/messages/ja.po";
import app from "../../../messages/ja.po";

export const Messages = createMessagesProvider(player, learn, learnerWeb, app);
