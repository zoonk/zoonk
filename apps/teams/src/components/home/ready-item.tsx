import { getSendPath, getThingPath } from "@/lib/send-paths";
import { getCompanyPath } from "@/lib/company-paths";
import { type getDayOne, isForChat } from "@/lib/home-reads";
import { type Ground } from "@zoonk/learn/_components/ground";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getExtracted } from "next-intl/server";
import { MainLink, drawPicture } from "./item-parts";
import { type QueueItem } from "./queue-item";

type Day = NonNullable<Awaited<ReturnType<typeof getDayOne>>>;

async function findReady(company: string, { course, law, situation }: Day) {
  const getGivePath = (await isForChat(company)) ? getSendPath : getThingPath;

  if (course?.isReady) {
    return {
      path: getGivePath({ kind: "training", trainingId: course.id }),
      title: course.title,
    };
  }

  if (situation) {
    return {
      path: getGivePath({ kind: "situation", situationId: situation.id }),
      title: situation.title,
    };
  }

  return !course && law
    ? {
        path: law.trainingId ? `/required/${law.trainingId}` : `/required/law/${law.cardId}`,
        title: law.title,
      }
    : null;
}

/** The first thing a company made, for as long as nobody has it. */
export async function readReadyItem({
  company,
  day,
  ground,
}: {
  company: string;
  day: Day;
  ground: Ground;
}): Promise<QueueItem | null> {
  const [t, ready] = await Promise.all([getExtracted(), findReady(company, day)]);

  if (!ready) {
    return null;
  }

  const href = getCompanyPath(company, ready.path);

  return {
    ...drawPicture(getSticker("open book"), { ground }),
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
