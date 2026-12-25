import learn from "@zoonk/learn/messages/pt.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/pt.po";
import player from "@zoonk/player/messages/pt.po";
import school from "../../../messages/pt.po";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
