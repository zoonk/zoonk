"use client";

import { SettleCard } from "@/components/look/settle-card";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { JoinButtons } from "./join-buttons";
import { useJoinWords } from "./use-join-words";

const FACE_SIZE = 56;
const MOST_FACES = 3;

/** Whoever asked to join, as Home's cover has them. */
export function WaitingCard({
  company,
  people,
}: Omit<React.ComponentProps<typeof JoinButtons>, "onAnswer">) {
  const toWords = useJoinWords();

  return (
    <SettleCard
      {...toWords(people)}
      picture={<FaceStack isNamed most={MOST_FACES} people={people} size={FACE_SIZE} />}
    >
      <JoinButtons
        company={company}
        onAnswer={(words, plan) => {
          // Once a plan's sheet is open, it says what they wait for.
          void Promise.resolve(plan).then((isOpen) => !isOpen && showSuccessToast(words));
        }}
        people={people}
      />
    </SettleCard>
  );
}
