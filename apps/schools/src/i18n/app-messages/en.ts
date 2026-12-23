import learn from "@zoonk/learn/messages/en.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/en.po";
import player from "@zoonk/player/messages/en.po";
import school from "../../../messages/en.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
