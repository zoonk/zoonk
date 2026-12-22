"use client";

import {
  type BuddyConversations,
  type LessonQuestionResource,
} from "@zoonk/core/lesson-questions/contract";
import {
  type BuddyConversation,
  type BuddyConversationList,
} from "@zoonk/learn/buddies/buddy-screen";
import { usePathname, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getFromBrowser, sendFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { safeAsync } from "@zoonk/utils/error";
import { currentVisit, onNavigationStart } from "@zoonk/utils/page-visit";
import { startTransition, useEffect, useRef, useState } from "react";

type OlderConversations = Pick<BuddyConversations, "conversations" | "nextCursor">;

type SavedQuestion = { conversationId: string; question: LessonQuestionResource };

const NAMED_CONVERSATION = /^\/buddy\/(?!new$|earlier-questions$)(?<id>[^/]+)$/u;

const NEW_CONVERSATION = "/buddy/new";

const BLANK_PAGE = /\/buddy(?:\/new)?\/?$/u;

const CONVERSATION_PAGE = /\/buddy\/[^/]+\/?$/u;

async function readOlder({
  cursor,
  goalId,
}: {
  cursor: string;
  goalId: string;
}): Promise<OlderConversations | null> {
  const contract = safeAsync(() => import("@zoonk/core/lesson-questions/contract"));

  const response = await getFromBrowser(
    `/v1/goals/${encodeURIComponent(goalId)}/buddy/conversations?cursor=${encodeURIComponent(cursor)}`,
  );

  if (!response?.ok) {
    return null;
  }

  const { data: body } = await safeAsync<unknown>(() => response.json());
  const { data: schemas } = await contract;
  return schemas?.buddyConversationsSchema.safeParse(body).data ?? null;
}

function newestFirst(left: BuddyConversation, right: BuddyConversation) {
  return (
    Date.parse(right.lastAskedAt) - Date.parse(left.lastAskedAt) || right.id.localeCompare(left.id)
  );
}

function listConversations({
  asked,
  read,
}: {
  asked: readonly BuddyConversation[];
  read: readonly BuddyConversation[];
}): BuddyConversation[] {
  const byId = new Map<string, BuddyConversation>();

  // Give the server's first page the final say on titles.
  for (const conversation of [...asked, ...read.toReversed()]) {
    const previous = byId.get(conversation.id);

    byId.set(conversation.id, {
      ...conversation,
      lastAskedAt:
        previous && Date.parse(previous.lastAskedAt) > Date.parse(conversation.lastAskedAt)
          ? previous.lastAskedAt
          : conversation.lastAskedAt,
    });
  }

  return [...byId.values()].toSorted(newestFirst);
}

/** The address changes in place: the page isn't read again, so the answer on its way keeps coming. */
function nameConversationInUrl(conversationId: string) {
  const { pathname } = globalThis.location;

  globalThis.history.replaceState(
    null,
    "",
    pathname.replace(BLANK_PAGE, `/buddy/${conversationId}`),
  );
}

/** The conversation the URL names, unless it's another goal's: that URL becomes `/buddy`. */
function useNamedConversation({
  isOfAnotherGoal,
  pathname,
  removed,
}: {
  isOfAnotherGoal: (conversationId: string) => boolean;
  removed: ReadonlySet<string>;
  pathname: string;
}): string | null {
  const address = NAMED_CONVERSATION.exec(pathname)?.groups?.id ?? null;
  const misplaced = address !== null && isOfAnotherGoal(address);
  const deleted = address !== null && removed.has(address);

  useEffect(() => {
    if (misplaced || deleted) {
      const path = globalThis.location.pathname.replace(
        CONVERSATION_PAGE,
        deleted ? NEW_CONVERSATION : "/buddy",
      );

      globalThis.history.replaceState(null, "", path);
    }
  }, [deleted, misplaced]);

  return misplaced ? null : address;
}

/**
 * A blank one's id is retired the moment its first question is sent, and the page that sent it
 * keeps showing it until the learner goes elsewhere, however late its save and the router's take on
 * its address come. While that first question is on its way it's the newest one, and if the server
 * saves nothing it becomes the blank one again, so a new conversation finds the question to retry,
 * unless the learner is already writing in a blank one. Ids are made outside the updates, so an update React
 * applies again keeps them. Only the visit that sent it may name it in the address: a hidden page's
 * state can lag behind the learner leaving it.
 */
function useBlankConversation() {
  const [state, setState] = useState(() => ({
    blankId: crypto.randomUUID(),
    created: new Set<string>() as ReadonlySet<string>,
    pending: null as string | null,
    sent: null as string | null,
  }));

  const sentFrom = useRef<{ id: string; here: () => boolean } | null>(null);

  useEffect(() => {
    const stop = onNavigationStart(() =>
      startTransition(() =>
        setState((current) => (current.sent === null ? current : { ...current, sent: null })),
      ),
    );

    return () => {
      stop();
    };
  }, []);

  const noteConversation = ({ asking, id }: { asking: boolean; id: string }) => {
    const next = crypto.randomUUID();

    if (asking && id === state.blankId) {
      sentFrom.current = { here: currentVisit(), id };
    }

    if (asking) {
      setState((current) =>
        current.blankId === id
          ? { blankId: next, created: new Set(current.created).add(id), pending: id, sent: id }
          : current,
      );
    }
  };

  const restoreRejected = ({ conversationId }: { conversationId: string }) =>
    setState((current) =>
      current.pending === conversationId
        ? { ...current, blankId: conversationId, pending: null }
        : current,
    );

  const noteSaved = (id: string) =>
    setState((current) => (current.pending === id ? { ...current, pending: null } : current));

  const forget = (id: string) =>
    setState((current) => ({
      ...current,
      pending: current.pending === id ? null : current.pending,
      sent: current.sent === id ? null : current.sent,
    }));

  const startAnother = () => {
    const next = crypto.randomUUID();
    setState((current) => ({ ...current, blankId: next }));
  };

  const sentHere = (id: string) => sentFrom.current?.id === id && sentFrom.current.here();

  return { ...state, forget, noteConversation, noteSaved, restoreRejected, sentHere, startAnother };
}

function newestAsked({ asked, readAt }: { asked: readonly BuddyConversation[]; readAt: number }) {
  const [newest] = asked;
  return newest && Date.parse(newest.lastAskedAt) > readAt ? newest.id : null;
}

/** The address the router lands on wins over the one sent here, unless it names a deleted one. */
function pickOpen({
  currentId,
  isBlankPage,
  named,
  removed,
  sent,
}: {
  currentId: string | null;
  isBlankPage: boolean;
  named: string | null;
  removed: ReadonlySet<string>;
  sent: string | null;
}) {
  const addressed = named !== null && !removed.has(named) ? named : null;
  return addressed ?? sent ?? named ?? (isBlankPage ? null : currentId);
}

/**
 * `/buddy` opens the conversation the learner asked in today, as the server read it or as asked
 * here since (`readAt` tells which is newer), and a blank one otherwise, as `/buddy/new` always
 * does. A blank one's id is made here: its first question creates it under that id.
 */
export function useBuddyConversations({
  goalId,
  isOfAnotherGoal,
  read,
  readAt,
}: {
  goalId: string;
  isOfAnotherGoal: (conversationId: string) => boolean;
  /** Null for a guest, who can't ask and so has none. */
  read: BuddyConversations | null;
  readAt: number;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const {
    blankId,
    created,
    forget,
    noteConversation,
    noteSaved,
    pending,
    restoreRejected,
    sent,
    sentHere,
    startAnother,
  } = useBlankConversation();

  const [older, setOlder] = useState<OlderConversations | null>(null);
  const [asked, setAsked] = useState<readonly BuddyConversation[]>([]);
  const [request, setRequest] = useState<"busy" | "failed" | "idle">("idle");

  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const listRevision = useRef(0);
  const named = useNamedConversation({ isOfAnotherGoal, pathname, removed });

  const openId = pickOpen({
    currentId: pending ?? newestAsked({ asked, readAt }) ?? read?.currentId ?? null,
    isBlankPage: pathname === NEW_CONVERSATION,
    named,
    removed,
    sent,
  });

  const open =
    openId && !removed.has(openId) ? { blank: false, id: openId } : { blank: true, id: blankId };

  const isListed = (conversationId: string) =>
    [...(read?.conversations ?? []), ...(older?.conversations ?? []), ...asked].some(
      ({ id }) => id === conversationId,
    );

  const questionSaved = ({ conversationId, question }: SavedQuestion) => {
    noteSaved(conversationId);

    // A conversation older than the pages read has a title this visit never saw: the list read again
    // brings its row.
    if (!created.has(conversationId) && !isListed(conversationId)) {
      router.refresh();
      return;
    }

    setAsked((current) =>
      [
        {
          id: conversationId,
          lastAskedAt: question.createdAt,
          title:
            current.find(({ id }) => id === conversationId)?.title ??
            question.question.trim().replaceAll(/\s+/gu, " "),
        },
        ...current.filter(({ id }) => id !== conversationId),
      ].toSorted(newestFirst),
    );

    if (sentHere(conversationId) && BLANK_PAGE.test(globalThis.location.pathname)) {
      nameConversationInUrl(conversationId);
    }
  };

  const questionRejected = (rejected: { conversationId: string }) => {
    if (!open.blank) {
      restoreRejected(rejected);
    }
  };

  if (!read) {
    return { list: null, noteConversation, open, questionRejected, questionSaved };
  }

  const remove = async () => {
    const here = currentVisit();
    const url = globalThis.location.href;

    const response = await sendFromBrowser({
      method: "DELETE",
      path: `/v1/goals/${encodeURIComponent(goalId)}/buddy/conversations/${encodeURIComponent(open.id)}`,
    });

    if (!response?.ok) {
      return false;
    }

    listRevision.current += 1;
    setOlder(null);
    setRequest("idle");
    setAsked((current) => current.filter(({ id }) => id !== open.id));
    forget(open.id);
    setRemoved((current) => new Set(current).add(open.id));

    if (here() && url === globalThis.location.href) {
      startAnother();
      router.replace(NEW_CONVERSATION);
      router.refresh();
    }

    return true;
  };

  const cursor = older ? older.nextCursor : read.nextCursor;

  const conversations = listConversations({
    asked,
    read: [...read.conversations, ...(older?.conversations ?? [])],
  }).filter(({ id }) => !removed.has(id));

  const showMore = async (from: string) => {
    const revision = listRevision.current;
    setRequest("busy");
    const page = await readOlder({ cursor: from, goalId });

    if (revision !== listRevision.current) {
      return;
    }

    if (page) {
      setOlder((current) => ({
        conversations: [...(current?.conversations ?? []), ...page.conversations],
        nextCursor: page.nextCursor,
      }));
    }

    setRequest(page ? "idle" : "failed");
  };

  const list: BuddyConversationList = {
    conversationHref: (id) => `/buddy/${id}`,
    conversations,
    more: cursor
      ? {
          busy: request === "busy",
          failed: request === "failed",
          show: () => void showMore(cursor),
        }
      : null,
    newHref: NEW_CONVERSATION,
    // A conversation is listed the moment it's saved, a beat before the address names it.
    openId: open.blank && !conversations.some(({ id }) => id === open.id) ? null : open.id,
  };

  return { list, noteConversation, open, questionRejected, questionSaved, remove };
}
