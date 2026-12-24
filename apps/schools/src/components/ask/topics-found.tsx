import { ItemCode } from "@/components/library/item-code";
import { ListCredits } from "@/components/library/official-text";
import { useWaitWords } from "@/components/plan/not-written";
import { getItemPath } from "@/lib/school-paths";
import { type TopicsAnswer } from "@zoonk/core/schools/ask/query-answer";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { useExtracted } from "next-intl";

function TopicRow({
  item: { code, id, subjectId, title },
  state,
}: {
  item: TopicsAnswer["items"][number];
  /** How far its plan is. The sentence over the only one says it already. */
  state: string | false;
}) {
  return (
    <li>
      <ListRowLink href={getItemPath({ itemId: id, subjectId })}>
        <ListRowBody>
          <ListRowContent>
            {code && <ItemCode>{code}</ItemCode>}
            <ListRowTitle className="line-clamp-2">
              <ItemLine text={title} />
            </ListRowTitle>
          </ListRowContent>
          {state && <ListRowTrailing className="font-sans">{state}</ListRowTrailing>}
        </ListRowBody>
      </ListRowLink>
    </li>
  );
}

/** Whether there's a lesson plan for something to teach, over the topics it may be. */
export function TopicsFound({ items }: Pick<TopicsAnswer, "items">) {
  const t = useExtracted();
  const sayWait = useWaitWords();
  const [first] = items;

  const ready = t({
    description: "A lesson plan somebody can teach now.",
    message: "Ready to teach",
  });

  const say = () => {
    if (!first) {
      return t("Nothing found. Try other words.");
    }

    if (items.length === 1) {
      return first.wait ? sayWait(first.wait).title : ready;
    }

    const count = items.filter(({ wait }) => !wait).length;

    return count === 0
      ? t({ description: "None of some topics has a lesson plan.", message: "None is ready yet" })
      : t({
          description: "How many of the topics below have a lesson plan.",
          message: "{count} of {total} ready to teach",
          values: { count: String(count), total: String(items.length) },
        });
  };

  return (
    <div className="flex flex-col gap-8">
      <h2 className="text-2xl font-semibold tracking-tight text-balance">{say()}</h2>
      {first && (
        <ListGroup as="ul">
          {items.map((item) => (
            <TopicRow
              item={item}
              key={item.id}
              state={items.length > 1 && (item.wait ? sayWait(item.wait).title : ready)}
            />
          ))}
        </ListGroup>
      )}
      <ListCredits items={items} />
    </div>
  );
}
