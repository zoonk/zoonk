import "server-only";
import { createMessageCache, mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerAppMessages } from "@zoonk/learner-web/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";

type Messages = Record<string, unknown>;

async function appMessages(locale: string): Promise<Messages> {
  return readCatalog(
    await import(`../../messages/${locale}.po`),
    `app messages for locale "${locale}"`,
  );
}

async function loadAllMessages(locale: string): Promise<Messages> {
  const catalogs = await Promise.all([learnerAppMessages(locale), appMessages(locale)]);
  return mergeMessages(...catalogs);
}

const CLIENT_NAMESPACES = {
  approve: ["approve", "passkeys"],
  continue: ["useAnotherAccount"],
  goal: ["publicGoal", "goalField", "homePlay"],
  join: ["join", "useAnotherAccount"],
  marketing: ["publicGoal", "goalField", "homePlay", "mindMapMaker", "askBox"],
  notFound: ["publicFrame"],
  pricing: ["pricing", "publicGoal", "goalField"],
  shell: ["shell", "publicFrame", "feedback"],
  unsubscribe: ["unsubscribe"],
} as const;

export type ClientMessageScope = keyof typeof CLIENT_NAMESPACES;

async function loadClientMessages(locale: string, scope: ClientMessageScope): Promise<Messages> {
  const messages = await getAllMessages(locale);
  const namespaces = CLIENT_NAMESPACES[scope];
  return Object.fromEntries(namespaces.map((namespace) => [namespace, messages[namespace]]));
}

const mergeOnce = createMessageCache();

export function getAllMessages(locale: string): Promise<Messages> {
  return mergeOnce(`all:${locale}`, () => loadAllMessages(locale));
}

export function getClientMessages(locale: string, scope: ClientMessageScope): Promise<Messages> {
  return mergeOnce(`${scope}:${locale}`, () => loadClientMessages(locale, scope));
}
