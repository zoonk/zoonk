import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "@zoonk/learn/_components/verdict-bar";
import { Button } from "@zoonk/ui/components/button";
import { NextIntlClientProvider } from "next-intl";

export function MarkDemo() {
  return (
    <NextIntlClientProvider>
      <AnswerOptionGroup arrives className="max-w-sm">
        <AnswerOption disabled marker={1} picked result="wrong">
          A red photon
        </AnswerOption>
        <AnswerOption disabled marker={2} picked={false} result="right">
          A violet photon
        </AnswerOption>
      </AnswerOptionGroup>
    </NextIntlClientProvider>
  );
}

export function RiseDemo() {
  return (
    <NextIntlClientProvider>
      <div className="border-border flex h-72 max-w-sm flex-col overflow-hidden rounded-xl border">
        <div className="text-muted-foreground flex min-h-0 flex-1 items-center justify-center text-sm">
          The question
        </div>

        <TaskActionBar
          arrives
          band={
            <VerdictBar tone="wrong">
              <VerdictBarHeader>
                <VerdictBarVerdict verdict="incorrect" />
              </VerdictBarHeader>
              <VerdictBarAnswer>A violet photon</VerdictBarAnswer>
              <VerdictBarReason>Violet has the shortest waves of these.</VerdictBarReason>
            </VerdictBar>
          }
          tone="wrong"
        >
          <TaskActions>
            <Button className="w-full" size="xl">
              Continue
            </Button>
          </TaskActions>
        </TaskActionBar>
      </div>
    </NextIntlClientProvider>
  );
}
