"use client";

import { makeBoardSender } from "@/lib/room/board-sender";
import { type BoardWish } from "@/lib/room/board-wish";
import { useTryAgain } from "@/lib/use-try-again";
import {
  type PhoneRoom,
  findOpenRoom,
  getPhoneRooms,
  loadPhoneRooms,
  sendWaitingRooms,
  subscribeToPhoneRooms,
} from "@/offline/phone-rooms";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

const TRY_AGAIN_MS = 10_000;
const NO_ROOMS: readonly PhoneRoom[] = [];

/** What this phone was in the middle of asking here, once it has read what it kept. */
export function useOpenRoom(opened: RoomToAsk) {
  const rooms = useSyncExternalStore(subscribeToPhoneRooms, getPhoneRooms, () => NO_ROOMS);
  const [runId, setRunId] = useState<string | null>(null);
  const [isRead, setIsRead] = useState(false);

  const { seenBy } = opened;

  const onRead = useEffectEvent(() => {
    setRunId(findOpenRoom({ now: Date.now(), opened })?.run.id ?? null);
    setIsRead(true);
  });

  useEffect(() => {
    void loadPhoneRooms([seenBy]).then(() => onRead());
  }, [seenBy]);

  return { isRead, phone: rooms.find(({ run }) => run.id === runId) ?? null, setRunId };
}

/** Sends each question as soon as it's over, and again when the line comes back. */
export function useSendRooms({ saved }: { saved: number }) {
  const t = useExtracted();

  const send = async () => {
    const refused = await sendWaitingRooms();

    refused.forEach((name) => {
      showErrorToast(t("What {name} answered couldn’t be saved.", { name }));
    });
  };

  const onSaved = useEffectEvent(() => void send());

  useEffect(() => {
    if (saved > 0) {
      onSaved();
    }
  }, [saved]);

  useTryAgain({ everyMs: TRY_AGAIN_MS, send });
}

/** Says on the class's board what this phone shows, once somebody asked for its code. */
export function useBoardSender({
  classSubjectId,
  isOpen,
  wish,
}: {
  classSubjectId: string;
  isOpen: boolean;
  wish: BoardWish | null;
}) {
  const sender = useRef<ReturnType<typeof makeBoardSender> | null>(null);
  const said = JSON.stringify(wish);

  const speak = useEffectEvent(() => sender.current?.wish(wish));

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const made = makeBoardSender(classSubjectId);
    sender.current = made;

    return () => {
      sender.current = null;
      made.stop();
    };
  }, [classSubjectId, isOpen]);

  useEffect(() => {
    if (isOpen && said) {
      speak();
    }
  }, [said, isOpen]);
}
