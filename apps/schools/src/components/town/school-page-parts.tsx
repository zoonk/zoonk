"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { getKindPicture } from "@/components/look/kind-stickers";
import { ThingHead } from "@/components/look/thing-head";
import { useTookIt } from "@/components/rounds/use-took-it";
import { useNow } from "@/components/today/use-now";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { type TownTests } from "@zoonk/core/schools/rounds/town-tests";
import { type SeenTownSchool } from "@zoonk/core/schools/town/see-town-school";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { MailIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { useHereWords } from "../look/use-here-words";
import { isSoFar } from "./is-so-far";

type Leader = NonNullable<SeenTownSchool["leaders"]>[number];

const CIRCLE = 72;

/** The call and the email that reach whoever runs a school. */
function Reach({ leader: { email, name, phone } }: { leader: Leader }) {
  const t = useExtracted();

  return (
    <span className="flex flex-wrap gap-2">
      {phone && (
        <a className={buttonVariants()} href={`tel:${phone}`}>
          <PhoneIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "[phone] Opens the phone's own dialer on a principal's number.",
            id: "phoneSomeone",
            message: "Call {name}",
            values: { name },
          })}
        </a>
      )}
      {email && (
        <a
          aria-label={t("Email {name}", { name })}
          className={buttonVariants({ variant: phone ? "outline" : "default" })}
          href={`mailto:${email}`}
        >
          <MailIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "An empty box for an email address.", message: "Email" })}
        </a>
      )}
    </span>
  );
}

function LeaderLine({ leader: { isIn, name, phoneShown } }: { leader: Leader }) {
  const t = useExtracted();

  return (
    <FactSegments
      facts={[
        name,
        phoneShown,
        !isIn &&
          t({
            description: "Of a school's principal who was invited and never came in.",
            message: "Hasn’t signed in yet",
          }),
      ]}
    />
  );
}

/** A school's name and who runs it, with the call and the email that reach them. */
export function SchoolHead({
  crest,
  leaders,
  name,
}: {
  crest: React.ComponentProps<typeof SchoolCrest>["school"];
  /** Null for whoever may not see its people. */
  leaders: SeenTownSchool["leaders"];
  name: string;
}) {
  const t = useExtracted();
  const [first, ...others] = leaders ?? [];

  const none =
    leaders &&
    t({
      description: "A school whose town never invited who runs it.",
      message: "No principal yet",
    });

  return (
    <div className="flex flex-col gap-4">
      <ThingHead
        art={<SchoolCrest className="size-full text-2xl" school={crest} />}
        line={first ? <LeaderLine leader={first} /> : none}
        readout={first && <Reach leader={first} />}
        title={name}
      />
      {others.map((leader) => (
        <div className="flex flex-wrap items-center justify-between gap-3" key={leader.id}>
          <span className="text-muted-foreground text-sm">
            <LeaderLine leader={leader} />
          </span>
          <Reach leader={leader} />
        </div>
      ))}
    </div>
  );
}

/** A school's classes from the first grade on, each as its circle with how many of it are here. */
export function SchoolClasses({ school }: { school: SeenTownSchool }) {
  const t = useExtracted();
  const sayHere = useHereWords();
  const now = useNow(school.asOf);
  const { classes, grades, here, lateAt } = school;
  const order = grades.map(({ key }) => key);
  const isLate = lateAt !== null && Date.parse(lateAt) <= now;

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({ description: "The groups of students a school teaches.", message: "Classes" })}
        </PageSectionTitle>
        <PageSectionDetail>
          {here
            ? sayHere({ ...here, isSoFar: isSoFar(school) })
            : isLate &&
              t({
                description: "Classes whose attendance nobody took yet.",
                message: "No attendance yet",
              })}
        </PageSectionDetail>
      </PageSectionHeader>
      {classes.length > 0 ? (
        <ul className="flex flex-wrap gap-x-6 gap-y-4">
          {classes
            .toSorted(
              (a, b) => order.indexOf(a.gradeKeys[0] ?? "") - order.indexOf(b.gradeKeys[0] ?? ""),
            )
            .map((one) => (
              <li className="flex flex-col items-center gap-1.5" key={one.id}>
                <ClassCircle
                  name={one.name}
                  size={CIRCLE}
                  state={!one.here && isLate ? "untaken" : "plain"}
                />
                <span className="text-muted-foreground text-xs tabular-nums">
                  {one.here
                    ? t({
                        description:
                          "How many students are at school today, of how many were expected.",
                        message: "{here, number} of {of, number}",
                        values: { here: one.here.here, of: one.here.of },
                      })
                    : one.students}
                </span>
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "[school-need] A school that brought no list of its students yet.",
            message: "No students yet",
          })}
        </p>
      )}
    </PageSection>
  );
}

/** The town's tests this school is taking now, counted in its own classes. */
export function SchoolTests({ tests }: Pick<TownTests, "tests">) {
  const sayTook = useTookIt();

  return (
    <PictureCards>
      {tests.map((test) => (
        <PictureCard
          key={test.roundId}
          open={{ href: getRoundPath(test.roundId) }}
          picture={getKindPicture("test")}
          title={test.title}
        >
          {sayTook(test)}
        </PictureCard>
      ))}
    </PictureCards>
  );
}
