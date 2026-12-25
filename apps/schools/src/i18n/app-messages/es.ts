import learn from "@zoonk/learn/messages/es.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/es.po";
import player from "@zoonk/player/messages/es.po";
import school from "../../../messages/es.po";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
