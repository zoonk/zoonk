import { useExtracted } from "next-intl";

/** The switches over what others see that are about the page itself. */
export function useSeenNames() {
  const t = useExtracted();

  return {
    belt: t({ description: "A switch over what others see.", message: "Your belt" }),
    find: t({
      description: "Over the switch for whether search engines may list somebody's page.",
      message: "Who can find it",
    }),
    search: t({
      description: "A switch: whether Google and other search engines may list somebody's page.",
      message: "On Google and other searches",
    }),
    top: t({
      description: "Over the switches for what shows at the top of somebody's page.",
      message: "Beside your name",
    }),
  };
}
