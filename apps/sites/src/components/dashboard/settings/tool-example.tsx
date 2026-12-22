import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { getExtracted } from "next-intl/server";

/** What a tool is for, to someone who never connected one: what they'd ask, and what comes back. */
export async function ToolExample() {
  const t = await getExtracted();

  return (
    <div className="flex flex-col gap-4">
      <Bubble align="end" variant="muted">
        <BubbleContent className="rounded-br-sm">
          {t({
            description:
              "An example of what a company asks its own AI, such as Claude, about its Zoonk page.",
            message:
              "Add our new return policy to the course. And what did customers struggle with this week?",
          })}
        </BubbleContent>
      </Bubble>
      <Bubble variant="ghost">
        <BubbleContent>
          {t({
            description:
              "The AI's answer: it lists what customers struggled with (not shown), and the return policy waits for someone on the company's team.",
            message:
              "Here’s what they got stuck on. The new policy goes on your page once your team approves it.",
          })}
        </BubbleContent>
      </Bubble>
    </div>
  );
}
