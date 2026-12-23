import learn from "@zoonk/learn/messages/ko.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/ko.po";
import player from "@zoonk/player/messages/ko.po";
import school from "../../../messages/ko.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
