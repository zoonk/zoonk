import { getKindPicture } from "@/components/look/kind-stickers";
import { getItemPath } from "@/lib/library-paths";
import { type TopicsAnswer } from "@zoonk/core/schools/ask/query-answer";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";

type Topic = TopicsAnswer["items"][number];

function getState({ wait }: Topic) {
  if (!wait) {
    return "ready";
  }

  return wait.kind === "writing" ? "making" : "waiting";
}

/** Whether there's a plan for something to teach, over the topics it may be. */
export function TopicsFound({ items }: Pick<TopicsAnswer, "items">) {
  const t = useExtracted();
  const [first] = items;
  const count = items.filter(({ wait }) => !wait).length;

  const sayOne = ({ wait }: Topic) => {
    if (!wait) {
      return t({ description: "A lesson plan somebody can teach now.", message: "Ready to teach" });
    }

    return wait.kind === "writing"
      ? t("We’re making it.")
      : t({ description: "A topic has no plan yet.", message: "Not made yet" });
  };

  const sayAll = () => {
    if (!first) {
      return t("Nothing found. Try other words.");
    }

    if (items.length === 1) {
      return sayOne(first);
    }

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
      <h2 className="text-2xl font-semibold tracking-tight text-balance">{sayAll()}</h2>
      <PictureCards>
        {items.map((item) => (
          <PictureCard
            key={item.id}
            open={{ href: getItemPath({ itemId: item.id, subjectId: item.subjectId }) }}
            picture={getKindPicture("lesson")}
            state={getState(item)}
            title={item.title}
          />
        ))}
      </PictureCards>
    </div>
  );
}
