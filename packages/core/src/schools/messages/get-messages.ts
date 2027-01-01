import "server-only";
import { askSchool } from "../access/run-school-capability";
import { listMyMeetings } from "../meetings/offer-times";
import { seeRecipients } from "./find-recipients";
import { listTalks } from "./list-talks";
import { seeQuietHours } from "./quiet-hours-settings";
import { seeMessage } from "./see-message";
import { seeSentMessage } from "./see-sent-message";
import { seeThread } from "./see-thread";

/** Everyone this person is talking with, in every school. */
export async function getTalks() {
  "use cache: private";
  return askSchool(listTalks, {});
}

export async function getThread({ deliveryId }: { deliveryId: string }) {
  "use cache: private";
  return askSchool(seeThread, { deliveryId });
}

export async function getOwnMessage({ deliveryId }: { deliveryId: string }) {
  "use cache: private";
  return askSchool(seeMessage, { deliveryId });
}

export async function getSentMessage({ deliveryId }: { deliveryId: string }) {
  "use cache: private";
  return askSchool(seeSentMessage, { deliveryId });
}

export async function getRecipients({ classId }: { classId: string }) {
  "use cache: private";
  return askSchool(seeRecipients, { classId });
}

export async function getMyMeetings() {
  "use cache: private";
  return askSchool(listMyMeetings, {});
}

export async function getQuietHours({ schoolId }: { schoolId: string }) {
  "use cache: private";
  return askSchool(seeQuietHours, { schoolId });
}
