import learn from "@zoonk/learn/messages/ko.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { createMessagesProvider } from "@zoonk/learner-web/i18n/messages-provider";
import learnerWeb from "@zoonk/learner-web/messages/ko.po";
import player from "@zoonk/player/messages/ko.po";
import school from "../../../messages/ko.po";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
