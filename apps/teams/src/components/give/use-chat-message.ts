import { useExtracted } from "next-intl";
import { type NamedThing } from "./giving";

/** What goes in a team's group chat with the link, ready to send. */
export function useChatMessage(what: NamedThing | undefined, url: string): string {
  const t = useExtracted();

  if (!what) {
    return url;
  }

  const { minutes = 0, thing, title } = what;

  if (thing.kind === "situation") {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a conversation to practice, such as “The sofa arrived torn”, and {url} a link.",
      message:
        "Hi everyone! Try this one: {title}. It’s a short chat, and only you see how yours went. {url}",
      values: { title, url },
    });
  }

  if (minutes > 0) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message:
        "Hi everyone! This one’s for us: {title}. It’s about {minutes} minutes, and you can stop and come back. {url}",
      values: { minutes: String(minutes), title, url },
    });
  }

  return t({
    description:
      "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
    message: "Hi everyone! This one’s for us: {title}. You can stop and come back. {url}",
    values: { title, url },
  });
}
