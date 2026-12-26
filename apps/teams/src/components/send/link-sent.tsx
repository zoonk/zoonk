import { type MadeLink, MessageReady } from "@/components/people/message-ready";
import { LINK_PEOPLE_PATH } from "@/lib/send-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";
import { type Sending } from "./sending";

function useMessage({ lessons, title }: Sending, url: string): string {
  const t = useExtracted();

  if (lessons && lessons.minutes > 0) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message:
        "Hi everyone! This one’s for us: {title}. It’s about {minutes} minutes, and you can stop and come back. {url}",
      values: { minutes: String(lessons.minutes), title, url },
    });
  }

  if (lessons) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message: "Hi everyone! This one’s for us: {title}. You can stop and come back. {url}",
      values: { title, url },
    });
  }

  return t({
    description:
      "A message from whoever runs a small company to their team's group chat, already written. {title} is a conversation to practice, such as “The sofa arrived torn”, and {url} a link.",
    message:
      "Hi everyone! Try this one: {title}. It’s a short chat, and only you see how yours went. {url}",
    values: { title, url },
  });
}

export function LinkSent({
  company,
  made,
  priceLine,
  sending,
}: {
  company: MyCompany;
  made: MadeLink;
  priceLine: string | null;
  sending: Sending;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const words = useMessage(sending, made.url);

  return (
    <MessageReady
      backTo={LINK_PEOPLE_PATH}
      company={company}
      send={t({
        description:
          "A button. Opens a phone's own list of chats, to send a message that's already written.",
        message: "Send it to the group",
      })}
      title={sending.title}
      words={words}
    >
      <p className="bg-muted rounded-2xl p-5 leading-7 wrap-anywhere select-all">{words}</p>
      <div className="text-muted-foreground flex flex-col gap-2 text-sm">
        <p>
          {t("It works until {day}. Nobody gets in before you say yes.", {
            day: formatDate(made.endsAt, "sentence"),
          })}
        </p>
        {priceLine && <p>{priceLine}</p>}
      </div>
    </MessageReady>
  );
}
