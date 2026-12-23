import "server-only";
import { getLearnerSession } from "../users/get-session";
import { type OnboardingMissionsView } from "./onboarding-missions-contract";
import { loadOnboardingMissionsView } from "./onboarding-missions-view";
import { trackFinishedMissions } from "./settle-onboarding-missions";

type Status = { status: string };

/** A write's result whose `done` outcomes carry the learner's onboarding missions after it. */
export type WithOnboardingMissions<Result extends Status, Done extends Result["status"]> =
  | Exclude<Result, { status: Done }>
  | (Extract<Result, { status: Done }> & { onboardingMissions: OnboardingMissionsView | null });

/**
 * Internal: runs the signed-in learner's write and, when it ends in one of `done`, adds their
 * onboarding missions after it, `finished` naming those its settlements finished.
 */
export async function withOnboardingMissions<
  Result extends Status,
  const Done extends Result["status"],
>({
  done,
  goalId,
  write,
}: {
  done: readonly Done[];
  goalId?: string | null;
  write: () => Promise<Result>;
}): Promise<WithOnboardingMissions<Result, Done>> {
  const { finished, result } = await trackFinishedMissions(write);

  const isDone = (written: Result): written is Extract<Result, { status: Done }> =>
    done.some((status) => status === written.status);

  const isOther = (written: Result): written is Exclude<Result, { status: Done }> =>
    !isDone(written);

  if (isOther(result)) {
    return result;
  }

  // TypeScript can't tell the two checks cover every result of a generic write.
  if (!isDone(result)) {
    throw new Error(`A write ended in ${result.status}, neither done nor not`);
  }

  const session = await getLearnerSession();

  // They teach Zoonk's own app, so a company's site has none.
  const onboardingMissions =
    session && !session.site
      ? await loadOnboardingMissionsView({ finished, goalId, userId: session.user.id })
      : null;

  return { ...result, onboardingMissions };
}
