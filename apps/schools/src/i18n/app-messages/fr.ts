import learn from "@zoonk/learn/messages/fr.po";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import learnerWeb from "@zoonk/learner-web/messages/fr.po";
import player from "@zoonk/player/messages/fr.po";
import school from "../../../messages/fr.po";
import { createMessagesProvider } from "./messages-provider";

export const Messages = createMessagesProvider(mergeMessages(player, learn, learnerWeb, school));
