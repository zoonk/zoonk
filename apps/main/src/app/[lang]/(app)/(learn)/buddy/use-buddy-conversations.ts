"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { getFromBrowser, sendFromBrowser } from "@/lib/api/browser-api";
import {
  type BuddyConversations,
  type LessonQuestionResource,
} from "@zoonk/core/lesson-questions/contract";
import {
  type BuddyConversation,
  type BuddyConversationList,
} from "@zoonk/learn/buddies/buddy-screen";
import { safeAsync } from "@zoonk/utils/error";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useEffect, useRef, useState } from "react";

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
 * Follows each question the learner sends. A blank one's id is retired the moment its first question
 * is sent: the page that sent it keeps showing it until the learner goes elsewhere, however late its
 * save and the router's take on its address come. The one asked in last is the newest until the page
 * is read again, so `/buddy` opens it.
 */
function useSentQuestions({ readAt, sending }: { readAt: number; sending: string | null }) {
  const [blankId, setBlankId] = useState(() => crypto.randomUUID());
  const [asking, setAsking] = useState<string | null>(null);
  const [latest, setLatest] = useState<{ id: string; readAt: number } | null>(null);
  const [sent, setSent] = useState<{ id: string; here: () => boolean } | null>(null);
  const startAnother = () => setBlankId(crypto.randomUUID());

  if (sending !== asking) {
    setAsking(sending);

    if (sending !== null) {
      setLatest({ id: sending, readAt });
    }

    if (sending !== null && sending === blankId) {
      setSent({ here: currentVisit(), id: sending });
      startAnother();
    }
  }

  return {
    blankId,
    forget: (conversationId: string) =>
      setLatest((current) => (current?.id === conversationId ? null : current)),
    latest: latest?.readAt === readAt ? latest.id : null,
    sentHere: () => (sent?.here() ? sent.id : null),
    startAnother,
  };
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
  sending,
}: {
  goalId: string;
  isOfAnotherGoal: (conversationId: string) => boolean;
  /** Null for a guest, who can't ask and so has none. */
  read: BuddyConversations | null;
  readAt: number;
  /** The open conversation while a question of it is on its way. */
  sending: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { blankId, forget, latest, sentHere, startAnother } = useSentQuestions({ readAt, sending });
  const [older, setOlder] = useState<OlderConversations | null>(null);
  const [asked, setAsked] = useState<readonly BuddyConversation[]>([]);
  const [request, setRequest] = useState<"busy" | "failed" | "idle">("idle");

  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const listRevision = useRef(0);
  const named = useNamedConversation({ isOfAnotherGoal, pathname, removed });

  const [newest] = asked;
  const askedSinceRead = newest && Date.parse(newest.lastAskedAt) > readAt;
  const currentId = latest ?? (askedSinceRead ? newest.id : (read?.currentId ?? null));
  const openId = sentHere() ?? named ?? (pathname === NEW_CONVERSATION ? null : currentId);

  const open =
    openId && !removed.has(openId) ? { blank: false, id: openId } : { blank: true, id: blankId };

  const isListed = (conversationId: string) =>
    [...(read?.conversations ?? []), ...(older?.conversations ?? []), ...asked].some(
      ({ id }) => id === conversationId,
    );

  const questionSaved = ({ conversationId, question }: SavedQuestion) => {
    // A conversation older than the pages read has a title this visit never saw: the list read again
    // brings its row.
    if (conversationId !== latest && !isListed(conversationId)) {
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

    if (conversationId === sentHere() && BLANK_PAGE.test(globalThis.location.pathname)) {
      nameConversationInUrl(conversationId);
    }
  };

  if (!read) {
    return { list: null, open, questionSaved };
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

  return { list, open, questionSaved, remove };
}
