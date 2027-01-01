import { getAwayPath, getChildPath, getReportPath, getWritePath } from "@/lib/family-paths";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SaidAway } from "./said-away";

/** "For Monday": what's due and what to know for their next day with classes. */
export async function nameNextDay({
  nextClassDay,
  today,
}: Pick<FamilyChild, "nextClassDay" | "today">): Promise<string> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return nextClassDay && nextClassDay !== today.day
    ? t({
        description:
          "[day] A page with what a child has to do and bring for their next day at school. {day} is a weekday or a date.",
        message: "For {day}",
        values: {
          day: formatIsoDate({ isoDate: nextClassDay, locale, role: "weekday", today: today.day }),
        },
      })
    : t({
        description: "[next-days] A page with what a child has to do and bring in the next days.",
        id: "childComingUp",
        message: "Coming up",
      });
}

/** What a parent comes to do about one child, each a press away. */
export async function ChildDoors({
  child,
  isOnToday = false,
}: {
  child: FamilyChild;
  /** A family's Today has its own button to say they're away. */
  isOnToday?: boolean;
}) {
  const [t, nextDay] = await Promise.all([getExtracted(), nameNextDay(child)]);
  const { coming, id, name, nextClassDay, saidAway, today } = child;
  const path = getChildPath(id);

  return (
    <>
      {saidAway.length > 0 && <SaidAway days={saidAway} personId={id} today={today.day} />}
      <Doors>
        {nextClassDay && !isOnToday && (
          <Door
            kind="sick"
            open={{ href: getAwayPath(id) }}
            title={t({
              description:
                "[button] A parent tells the school that their child, {name}, won't come or comes later.",
              message: "Say {name} is away or late",
              values: { name },
            })}
          />
        )}
        <Door
          kind="grades"
          open={{ href: getReportPath(id) }}
          title={t({
            description: "The title of a family's page with how their child is doing at school.",
            message: "How {name} is doing",
            values: { name },
          })}
        />
        <Door
          kind="message"
          open={{ href: getWritePath(id) }}
          title={t({
            description: "[button] A parent writes to somebody at their child's school.",
            message: "Write to school",
          })}
        />
        {coming.length > 0 && (
          <Door kind="giveWork" open={{ href: `${path}/next` }} title={nextDay} />
        )}
      </Doors>
      <ListGroup>
        <PictureRow
          open={{ href: `${path}/family` }}
          picture={getKindPicture("home")}
          title={t({
            description:
              "A family's page with who may pick their child up, what the school knows, and how it reaches them.",
            message: "Your details",
          })}
        />
      </ListGroup>
    </>
  );
}
