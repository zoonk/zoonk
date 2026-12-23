import learn from "@zoonk/learn/messages/it.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/it.po";
import player from "@zoonk/player/messages/it.po";
import school from "../../../messages/it.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
