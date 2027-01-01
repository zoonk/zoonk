import { getCompanyPath } from "@/lib/company-paths";
import { type getDayOne, isForChat } from "@/lib/home-reads";
import { getSendPath, getThingPath } from "@/lib/send-paths";
import { type Ground } from "@zoonk/learn/_components/ground";
import { getExtracted } from "next-intl/server";
import { MainLink, drawPicture, drawPractice } from "./item-parts";
import { type QueueItem } from "./queue-item";

type Ready = NonNullable<NonNullable<Awaited<ReturnType<typeof getDayOne>>>["ready"]>;

async function getGivePath(company: string, ready: Ready): Promise<string> {
  if (ready.kind === "law") {
    return ready.trainingId ? `/required/${ready.trainingId}` : `/required/law/${ready.cardId}`;
  }

  const toPath = (await isForChat(company)) ? getSendPath : getThingPath;

  return toPath(
    ready.kind === "training"
      ? { kind: "training", trainingId: ready.id }
      : { kind: "situation", situationId: ready.id },
  );
}

/** The first thing a company made, for as long as nobody has it. */
export async function readReadyItem({
  company,
  ground,
  ready,
}: {
  company: string;
  ground: Ground;
  ready: Ready;
}): Promise<QueueItem> {
  const [t, path] = await Promise.all([getExtracted(), getGivePath(company, ready)]);
  const href = getCompanyPath(company, path);

  return {
    ...(ready.kind === "situation" && ready.who
      ? drawPractice(ready.who)
      : drawPicture(ready.picture, { ground })),
    actions: (
      <MainLink href={href}>
        {t({ description: "A button. Opens who gets something.", message: "Give it to…" })}
      </MainLink>
    ),
    href,
    key: "ready",
    title: t({
      description: "On a company's first day. {course} is the course they made.",
      message: "{course} is ready",
      values: { course: ready.title },
    }),
  };
}
