import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { useTakenOffWords } from "@/components/courses/taken-off-words";
import { useDayWords } from "@/components/given/day";
import { PracticeFace } from "@/components/look/practice-face";
import { toFacePerson } from "@/components/look/to-face-person";
import { ProposedPath } from "@/components/path/proposed-path";
import { useEvery } from "@/components/required/use-rule-words";
import { type getProposal } from "@/lib/my-trainings";
import { type BrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { readDrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getReviewWords } from "@zoonk/learner-web/brands/review-words";
import { ChangeItem, NewLesson } from "@zoonk/review/change-item";
import { ChangedText } from "@zoonk/review/changed-text";
import { type ReviewWords } from "@zoonk/review/review-words";
import { MailIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { PartCard } from "./part-card";

export type SeenProposal = Extract<
  Awaited<ReturnType<typeof getProposal>>,
  { status: "ready" }
>["data"];

const FACES = 3;
const FACE_SIZE = 40;

type Faces = readonly Parameters<typeof toFacePerson>[0][];

type Part = SeenProposal["parts"][number];
type Change = BrandChangeReview["changes"][number];

function findLesson(change: Change | undefined, place: number) {
  return change?.items.flatMap((item) => (item.kind === "outline" ? item.lessons : []))[place];
}

function isTakenOff({ items, unit }: Change): boolean {
  return (
    unit === "course" &&
    items.some((item) => item.kind === "presence" && item.change === "archived")
  );
}

function TakenOff() {
  return <p>{useTakenOffWords()}</p>;
}

function OnPicture({ words }: { words: Part["onPicture"] }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-section">
        {t({
          description:
            "Title over the words written on a lesson's picture, where some of them change.",
          message: "On the picture",
        })}
      </h3>
      {words.map(({ after, before }) => (
        <p className="leading-7" key={before}>
          <ChangedText after={after} before={before} isWhole />
        </p>
      ))}
    </section>
  );
}

function PartContent({
  change,
  part: { onPicture, place },
  words,
}: {
  change: Change | undefined;
  part: Part;
  words: ReviewWords;
}) {
  const lesson = place === null ? null : findLesson(change, place);

  if (lesson) {
    return <NewLesson items={lesson.items} words={words} />;
  }

  // For a company's people, a course that goes is taken off the list, not deleted.
  if (change && isTakenOff(change)) {
    return <TakenOff />;
  }

  return (
    <div className="flex flex-col gap-6">
      {onPicture.length > 0 && <OnPicture words={onPicture} />}
      {change?.items.map((item, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a change's parts never reorder
        <ChangeItem item={item} key={index} words={words} />
      ))}
    </div>
  );
}

async function SituationWords({ page }: { page: NonNullable<SeenProposal["situation"]>["page"] }) {
  const t = await getExtracted();
  const { goals, offer, opening, person, secrets, story, wants, worse } = page;

  const lines = [
    { label: t("Who they are"), words: `${person.name}, ${person.relation}. ${person.about}` },
    {
      label: t({
        description:
          "[story-label] Over the story of a situation people practice, such as a sofa that arrived torn.",
        id: "situationStory",
        message: "What happened",
      }),
      words: story,
    },
    { label: t("How they start"), words: opening },
    { label: t("What they want"), words: wants },
    { label: t("What they hide"), words: secrets.map(({ hides }) => hides).join("\n") },
    { label: t("What makes it worse"), words: worse.join("\n") },
    { label: t("What your people can offer"), words: offer },
    { label: t("What your people practice"), words: goals.join("\n") },
  ].filter(({ words }) => words.trim() !== "");

  return (
    <dl className="flex flex-col divide-y">
      {lines.map(({ label, words }) => (
        <div className="flex flex-col gap-1 py-4" key={label}>
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="leading-7 wrap-break-word whitespace-pre-line">{words}</dd>
        </div>
      ))}
    </dl>
  );
}

type Given = NonNullable<SeenProposal["give"]>;
type By = NonNullable<Given["by"]>;

function WhoGets({ everyMonths, people, whoeverJoins }: Given) {
  const t = useExtracted();
  const every = useEvery();

  const who = whoeverJoins
    ? t({
        description: "Under a team: how many people get a course, now and later.",
        message:
          "{count, plural, one {# person, and whoever joins later} other {# people, and whoever joins later}}",
        values: { count: people },
      })
    : t("{count, plural, one {# person} other {# people}}", { count: people });

  return [who, everyMonths && every(everyMonths)].filter(Boolean).join(" · ");
}

function ByWhen({ by, today }: { by: By; today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);

  if (by.kind === "monthsIn") {
    return t({
      description: "By when a new person has to do something: so many months after they start.",
      message: "{count, plural, one {# month after they start} other {# months after they start}}",
      values: { count: by.months },
    });
  }

  return by.kind === "day"
    ? t({
        description: "When a course is for. {day} is a date, such as Jan 8, or a weekday.",
        message: "by {day}",
        values: { day: words(new Date(by.day)) },
      })
    : t({
        description: "When a course is for, counted from each person's first day at work.",
        message: "{count, plural, one {# day after they start} other {# days after they start}}",
        values: { count: by.days },
      });
}

async function ForWhom({
  faces,
  give,
  message,
  today,
}: Pick<SeenProposal, "give" | "message" | "today"> & { faces: Faces }) {
  if (!give && !message) {
    return null;
  }

  const t = await getExtracted();

  const toNames = (groups: { name: string }[] | null) =>
    groups === null ? t("Everybody") : groups.map(({ name }) => name).join(", ");

  const toCount = (count: number) =>
    t("{count, plural, one {# person} other {# people}}", { count });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "[audience] Title over who gets what an AI made.",
          id: "documentAudience",
          message: "For",
        })}
      </PageSectionTitle>
      <ListGroup>
        {give && (
          <ListRow className="items-center">
            {faces.length > 0 ? (
              <FaceStack
                count={give.people}
                most={FACES}
                people={faces.map((person) => toFacePerson(person))}
                size={FACE_SIZE}
              />
            ) : (
              <ListRowIcon>
                <UsersIcon />
              </ListRowIcon>
            )}
            <ListRowContent>
              <ListRowTitle>{toNames(give.groups)}</ListRowTitle>
              {give.thing && <ListRowDescription>{give.thing}</ListRowDescription>}
              <ListRowDescription>
                <WhoGets {...give} />
              </ListRowDescription>
            </ListRowContent>
            {give.by && (
              <ListRowTrailing>
                <ByWhen by={give.by} today={today} />
              </ListRowTrailing>
            )}
          </ListRow>
        )}
        {message && (
          <ListRow>
            <ListRowIcon>
              <MailIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="font-normal">{message.words}</ListRowTitle>
              <ListRowDescription>
                {[toNames(message.groups), toCount(message.people), message.thing]
                  .filter(Boolean)
                  .join(" · ")}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        )}
      </ListGroup>
    </PageSection>
  );
}

export async function Proposal({
  company,
  faces,
  proposal,
  review,
}: {
  company: string;
  /** Of whoever gets it, for somebody who leads them. Empty for anybody else. */
  faces: Faces;
  proposal: SeenProposal;
  review: BrandChangeReview | null;
}) {
  const [t, words] = await Promise.all([getExtracted(), getReviewWords()]);
  const changes = new Map((review?.changes ?? []).map((change) => [change.id, change]));
  const { give, message, parts, path, situation, today, why } = proposal;

  return (
    <>
      {why && (
        <p className="border-s-2 ps-3 wrap-anywhere">
          {t({
            description: "What somebody wrote when they turned down what an AI asked for.",
            message: "You said: {why}",
            values: { why },
          })}
        </p>
      )}
      {parts.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {parts.every(({ isOpened }) => isOpened)
              ? t({
                  description: "Title over lessons somebody opened, every one.",
                  message: "You read it all",
                })
              : t({
                  description:
                    "Title over courses and changes that wait for somebody to read them.",
                  message: "To read",
                })}
          </PageSectionTitle>
          <PictureCards most={LESSONS_ACROSS}>
            {parts.map((part) => {
              const change = part.fixId ? changes.get(part.fixId) : undefined;
              const lesson = part.place === null ? null : findLesson(change, part.place);

              const person = part.fixId === null ? readDrawnPerson(situation) : null;

              return (
                <PartCard
                  art={person && <PracticeFace person={person} size="88cqw" />}
                  company={company}
                  detail={
                    (part.isUnwritten && t("Not written")) ||
                    (lesson && words.screenCount(lesson.screens)) ||
                    (part.fixId === null && t("a conversation")) ||
                    undefined
                  }
                  ground={person ? "conversation" : "neutral"}
                  isOpened={part.isOpened}
                  key={part.id}
                  partId={part.id}
                  picture={getSticker(lesson ? "open book" : "sticky note")}
                  proposalId={proposal.id}
                  title={part.title ?? change?.title ?? t("A change")}
                >
                  {part.fixId === null && situation ? (
                    <SituationWords page={situation.page} />
                  ) : (
                    <PartContent change={change} part={part} words={words} />
                  )}
                </PartCard>
              );
            })}
          </PictureCards>
        </PageSection>
      )}
      {path && <ProposedPath path={path} />}
      <ForWhom faces={faces} give={give} message={message} today={today} />
    </>
  );
}
