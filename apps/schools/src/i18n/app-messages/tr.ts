import learn from "@zoonk/learn/messages/tr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/tr.po";
import player from "@zoonk/player/messages/tr.po";
import school from "../../../messages/tr.po";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
