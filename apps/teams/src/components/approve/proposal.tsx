import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { useTakenOffWords } from "@/components/courses/taken-off-words";
import { PracticeFace } from "@/components/look/practice-face";
import { ProposedPath } from "@/components/path/proposed-path";
import { type getProposal } from "@/lib/my-trainings";
import { type BrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { readDrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getReviewWords } from "@zoonk/learner-web/brands/review-words";
import { ChangeItem, NewLesson } from "@zoonk/review/change-item";
import { ChangedText } from "@zoonk/review/changed-text";
import { type ReviewWords } from "@zoonk/review/review-words";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { type Faces, ForWhom } from "./for-whom";
import { PartCard } from "./part-card";

export type SeenProposal = Extract<
  Awaited<ReturnType<typeof getProposal>>,
  { status: "ready" }
>["data"];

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

export async function Proposal({
  company,
  faces,
  proposal,
  review,
}: {
  company: string;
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
