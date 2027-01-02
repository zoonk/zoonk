import { announceAbsence, takeBackAbsence } from "../absences/announce-absence";
import { seeAbsences } from "../absences/list-absences";
import {
  callFamily,
  sayNoAnswer,
  sayWhatTheySaid,
  sayWhereTheyAre,
} from "../absences/look-for-child";
import { seeSaidAway } from "../absences/said-away";
import { seeAlarms } from "../absences/see-alarms";
import { type SchoolCapability } from "../access/define-school-capability";
import { recordAiChoice, sayAiChoice, seeAiChoice, seeAiNoes } from "../ai/family-no";
import {
  bookMeeting,
  bookTogether,
  listMeetingsTogether,
  seeMeetingTimes,
} from "../meetings/book-meeting";
import { cancelMeeting, listMyMeetings, offerMeetings } from "../meetings/offer-times";
import { seeAnswerFile } from "../messages/answer-files";
import { answerMessage } from "../messages/answer-message";
import { bringWords } from "../messages/bring-words";
import { seeRecipients } from "../messages/find-recipients";
import { listTalks } from "../messages/list-talks";
import { openMessage, stopMessages } from "../messages/open-message";
import { changeQuietHours, seeQuietHours } from "../messages/quiet-hours-settings";
import { seeMessage } from "../messages/see-message";
import { seeSentMessage } from "../messages/see-sent-message";
import { seeThread } from "../messages/see-thread";
import { sendMessage, sendToSchool, takeBackMessage, writeInTalk } from "../messages/send-message";
import { tellAboutReading } from "../messages/tell-about-reading";
import { seeTeachers, writeToTeacher } from "../messages/write-to-teacher";
import {
  answerFamilyRequest,
  askForAdult,
  chooseLanguage,
  seeFamily,
  seeFamilyRequests,
} from "./family-people";
import { listChildren } from "./list-children";
import { listQuestions } from "./list-questions";
import { addOwnContact, removeOwnContact } from "./own-contacts";
import { seeHomeNeeds } from "./see-home-needs";
import { seeReportWords } from "./see-report";

/** Families: messages, absences, their own page and meetings. */
export const FAMILY_CAPABILITIES = [
  announceAbsence,
  takeBackAbsence,
  callFamily,
  sayNoAnswer,
  sayWhatTheySaid,
  sayWhereTheyAre,
  seeAbsences,
  seeAlarms,
  answerFamilyRequest,
  askForAdult,
  chooseLanguage,
  seeFamily,
  seeFamilyRequests,
  listChildren,
  listQuestions,
  seeHomeNeeds,
  seeReportWords,
  seeSaidAway,
  recordAiChoice,
  sayAiChoice,
  seeAiChoice,
  seeAiNoes,
  addOwnContact,
  removeOwnContact,
  bookMeeting,
  bookTogether,
  listMeetingsTogether,
  seeMeetingTimes,
  cancelMeeting,
  offerMeetings,
  listMyMeetings,
  answerMessage,
  bringWords,
  changeQuietHours,
  seeQuietHours,
  seeAnswerFile,
  seeRecipients,
  listTalks,
  openMessage,
  stopMessages,
  seeMessage,
  seeSentMessage,
  seeThread,
  sendMessage,
  sendToSchool,
  tellAboutReading,
  takeBackMessage,
  writeInTalk,
  seeTeachers,
  writeToTeacher,
] as const satisfies readonly SchoolCapability[];
