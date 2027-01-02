import { useExtracted } from "next-intl";

/** On the cover once somebody pressed "I did it". */
export function useDoneWords(): (title: string) => string {
  const t = useExtracted();

  return (title) =>
    t({
      description: "After somebody said they did something on their list. {title} is that thing.",
      message: "{title}: done",
      values: { title },
    });
}
