"use client";

import { addTownSchoolsAction, inviteTownLeadersAction } from "@/lib/town-actions";
import { SCHOOLS_PATH } from "@/lib/town-paths";
import { useChange } from "@/lib/use-change";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { type TownInvited } from "@zoonk/core/schools/town/invite-leaders";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardSchool } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { chunk } from "@zoonk/utils/chunk";
import { MailIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CardsToPrint } from "../invite/invitation-cards";
import { EMAIL } from "../invite/invite-staff";
import { LeaderRow, type WaitingSchool } from "./leader-row";
import { type TypedLeader, readPastedLeaders } from "./pasted-leaders";

/** As many as the server takes in a few seconds, so a town of hundreds sees them go. */
const AT_ONCE = 20;

/** As many lines as a short message holds. */
const MOST_NAMED = 3;

const NOBODY: TypedLeader = { email: "", name: "" };

/** Who the office chose already. Somebody who only says they work there is theirs to choose. */
function toKnown({ invited }: WaitingSchool): TypedLeader {
  return invited ? { email: invited.email ?? "", name: invited.name } : NOBODY;
}

type Sending = { email: string | null; isAgain?: boolean; name: string; schoolId: string };

/** The ones to send now: filled in, and not only what was already sent. */
function toSend({
  again,
  leader: { email, name },
  school,
}: {
  /** Even when nothing changed, for one that somebody says never came. */
  again: boolean;
  leader: TypedLeader;
  school: WaitingSchool;
}): Sending[] {
  const address = email.trim();
  const known = toKnown(school);
  const isSame = known.name === name.trim() && known.email === address;
  const isSent = Boolean(school.invited?.until) && isSame && !again;

  return !name.trim() || isSent || (address && !EMAIL.test(address))
    ? []
    : [{ email: address || null, isAgain: again, name: name.trim(), schoolId: school.id }];
}

/** Whoever was invited with no address has only their code. Asked for again, it's the same one. */
function toPrint({ id, invited }: WaitingSchool): Sending[] {
  return invited?.until && !invited.email
    ? [{ email: null, name: invited.name, schoolId: id }]
    : [];
}

/** A few at a time. What was sent stays sent when a later one fails, and sending them all again emails only the rest. */
async function sendInTurns({
  onSent,
  people,
}: {
  onSent: (count: number) => void;
  people: readonly Sending[];
}) {
  const invited: TownInvited[] = [];
  const skipped: string[] = [];
  onSent(0);

  for (const leaders of chunk(people, AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- One after another, so what was sent can be counted.
    const answer = await inviteTownLeadersAction(leaders);

    if (answer.status !== "ready") {
      return answer;
    }

    invited.push(...answer.data.invited);
    skipped.push(...answer.data.skipped);
    onSent(invited.length);
  }

  return { data: { invited, skipped }, status: "ready" as const };
}

/** Says which pasted lines are of no school here, for the office to type in. */
function useSayUnplaced() {
  const t = useExtracted();

  return (unplaced: readonly string[]) => {
    if (unplaced.length > 0) {
      showErrorToast(
        t({
          description:
            "After somebody pasted principals from a spreadsheet: these lines are of no school on this page.",
          message:
            "{count, plural, one {We couldn’t tell which school this is for: {lines}} other {We couldn’t tell which schools these # are for: {lines}}}",
          values: {
            count: unplaced.length,
            lines: [
              ...unplaced.slice(0, MOST_NAMED),
              ...(unplaced.length > MOST_NAMED ? ["…"] : []),
            ].join(" · "),
          },
        }),
      );
    }
  };
}

/**
 * Who runs each school nobody is in yet, filled in one by one or pasted from a spreadsheet, and invited all at once.
 * The rest of each school is its principal's to bring.
 */
export function InviteLeaders({
  only,
  schools,
  town,
  townId,
}: {
  /** The page is about this school alone. */
  only: string | undefined;
  schools: readonly WaitingSchool[];
  town: CardSchool;
  townId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const sayUnplaced = useSayUnplaced();
  const [typed, setTyped] = useState<ReadonlyMap<string, TypedLeader>>(new Map());
  const [sentSoFar, setSentSoFar] = useState(0);
  const [printing, setPrinting] = useState<readonly TownInvited[] | null>(null);

  const { change, pending } = useChange({
    notConfirmed: t("We’re still checking who answers for your town."),
  });

  const shown = only ? schools.filter(({ id }) => id === only) : schools;
  const leaderOf = (school: WaitingSchool) => typed.get(school.id) ?? toKnown(school);
  const onPaper = shown.flatMap((school) => toPrint(school));

  const ready = shown.flatMap((school) =>
    toSend({ again: only !== undefined, leader: leaderOf(school), school }),
  );

  const sendAll = (people: readonly Sending[]) => sendInTurns({ onSent: setSentSoFar, people });

  const invite = () =>
    change(() => sendAll(ready), {
      onDone: ({ invited, skipped }) => {
        const emailed = invited.filter(({ sent }) => sent === "emailed").length;
        const failed = invited.filter(({ sent }) => sent === "failed");

        if (failed.length > 0) {
          showErrorToast(
            t("We couldn’t email {names}. Try again.", {
              names: failed.map(({ name }) => name).join(", "),
            }),
          );
        } else if (skipped.length > 0) {
          showErrorToast(
            t(
              "{count, plural, one {# school already has somebody. They invite the rest.} other {# schools already have somebody. They invite the rest.}}",
              { count: skipped.length },
            ),
          );
        } else if (emailed > 0) {
          showSuccessToast(
            t("{count, plural, one {# invitation sent} other {# invitations sent}}", {
              count: emailed,
            }),
          );
        }

        if (only && emailed > 0) {
          router.push(SCHOOLS_PATH);
        }
      },
    });

  const print = () =>
    change(() => sendAll(onPaper), { onDone: ({ invited }) => setPrinting(invited) });

  const ask = (lineId: string) =>
    change(() =>
      addTownSchoolsAction({ names: [], officialSchoolIds: [lineId], schoolId: townId }),
    );

  function paste(from: string, text: string): boolean {
    const pasted = readPastedLeaders({ from, schools: shown, text });

    if (!pasted) {
      return false;
    }

    const { leaders, unplaced } = pasted;
    setTyped(new Map([...typed, ...leaders]));

    sayUnplaced(unplaced);
    return true;
  }

  return (
    <>
      <ListGroup>
        {shown.map((school) => (
          <LeaderRow
            key={school.id}
            leader={leaderOf(school)}
            onAsk={ask}
            onChange={(leader) => setTyped(new Map([...typed, [school.id, leader]]))}
            onPaste={(text) => paste(school.id, text)}
            pending={pending}
            school={school}
          />
        ))}
      </ListGroup>
      <BottomBar>
        <BottomBarActions
          secondary={
            onPaper.length > 0 && (
              <Button
                disabled={pending}
                icon={<PrinterIcon aria-hidden="true" />}
                onClick={print}
                size="xl"
                type="button"
                variant="outline"
              >
                {t("{count, plural, one {Print # code} other {Print # codes}}", {
                  count: onPaper.length,
                })}
              </Button>
            )
          }
        >
          <Button
            busy={pending}
            disabled={ready.length === 0}
            icon={<MailIcon aria-hidden="true" />}
            onClick={invite}
            size="xl"
            type="button"
          >
            {pending && ready.length > AT_ONCE
              ? t("{sent, number} of {all, number}", { all: ready.length, sent: sentSoFar })
              : t("{count, plural, =0 {Invite} one {Invite # person} other {Invite # people}}", {
                  count: ready.length,
                })}
          </Button>
        </BottomBarActions>
      </BottomBar>
      <CardsToPrint
        cards={
          printing?.flatMap(({ name, paper, school }) =>
            paper
              ? [
                  {
                    address: `${new URL(paper.scans).host}/join`,
                    code: showCode(paper.code),
                    detail: school.name,
                    name,
                    scans: paper.scans,
                  },
                ]
              : [],
          ) ?? null
        }
        onDone={() => setPrinting(null)}
        school={town}
        title={t("Your code to join. Cut along the lines.")}
      />
    </>
  );
}
