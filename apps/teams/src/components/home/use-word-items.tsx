import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getNotePath } from "@/lib/training-paths";
import { type DecisionOf } from "@zoonk/core/teams/results/decision-contract";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { AnswerQuestion, ReadAnswer } from "./answer-sheets";
import { MainLink, drawPeople, drawPicture } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useReadWords } from "./use-read-words";

type EntryOf<Kind extends QueueEntry["kind"]> = Extract<QueueEntry, { kind: Kind }>;

/** Whoever left their name off is somebody. */
function useAskedTitle() {
  const t = useExtracted();

  return (from: { name: string } | null): string =>
    from
      ? t({
          description: "Somebody asked a colleague a question. {name} is who asked.",
          message: "{name} asked you something",
          values: { name: getFirstName(from.name) },
        })
      : t({
          description: "Somebody asked a colleague a question, and left their name off.",
          message: "Somebody asked you something",
        });
}

export function useNoteItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const toAskedTitle = useAskedTitle();
  const read = useReadWords();

  return ({ from, id, isWrong, title, words }: DecisionOf<"note">): QueueItem => {
    const href = getNotePath({ company, noteId: id });

    return {
      ...(from
        ? drawPeople([toFacePerson(from)], ground)
        : drawPicture(getSticker("speech bubble"), { ground })),
      actions: <MainLink href={href}>{read}</MainLink>,
      href,
      key: id,
      line: words,
      title:
        isWrong && title
          ? t({
              description:
                "Somebody says a course teaches something that isn't how their company does it. {title} is the course.",
              message: "Something’s wrong in “{title}”",
              values: { title },
            })
          : toAskedTitle(from),
    };
  };
}

export function useQuestionItem({ company, ground }: OnHome) {
  const toAskedTitle = useAskedTitle();

  return (question: EntryOf<"question">["question"]): QueueItem => {
    const { from, id, words } = question;

    const title = toAskedTitle(from);

    return {
      ...(from
        ? drawPeople([toFacePerson(from)], ground)
        : drawPicture(getSticker("speech bubble"), { ground })),
      actions: <AnswerQuestion company={company} id={id} title={title} words={words} />,
      key: id,
      line: <span className="line-clamp-3 wrap-anywhere">{words}</span>,
      title,
    };
  };
}

export function useAnswerItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const read = useReadWords();

  return (answer: EntryOf<"answer">["answer"]): QueueItem => {
    const { asked, from, id, kind, words } = answer;

    const title = from
      ? t({
          description: "A row, and the title of what it opens. {name} is a person who answered.",
          message: "{name} answered you",
          values: { name: getFirstName(from.name) },
        })
      : t({
          description: "A row, and the title of what it opens: the company answered a question.",
          message: "You have an answer",
        });

    const href = kind === "practice" ? getCompanyPath(company, `/practice/shown/${id}`) : undefined;

    return {
      ...(from
        ? drawPeople([toFacePerson(from)], ground)
        : drawPicture(getSticker("speech bubble"), { ground })),
      actions: href ? (
        <MainLink href={href}>{read}</MainLink>
      ) : (
        <ReadAnswer asked={asked} company={company} id={id} title={title} words={words} />
      ),
      href,
      key: id,
      line: <span className="line-clamp-2 wrap-anywhere">{words}</span>,
      title,
    };
  };
}
