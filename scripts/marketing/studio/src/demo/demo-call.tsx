"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { ConversationIntro } from "@zoonk/learn/language/conversation/conversation-intro";
import { ConversationResult } from "@zoonk/learn/language/conversation/conversation-result";
import { SpeakingMockResult } from "@zoonk/learn/language/conversation/speaking-mock-result";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";

/**
 * A practice call as it opens, or its feedback once it ended. Nothing connects: the call needs a
 * microphone and an account, so its start does nothing here.
 */
export function DemoCall({ back, call }: { back: string; call: LanguageConversationView }) {
  if (!call.result) {
    return (
      <div>
        <ConversationIntro conversation={call} exitHref={back} onStart={() => null} />
      </div>
    );
  }

  if (call.result.feedback?.kind === "speakingMock") {
    // A still opens on each criterion's band, past the overall one the result opens on.
    return (
      <div data-still-enter={1}>
        <SpeakingMockResult
          ask={null}
          buddy={null}
          conversation={call}
          earned={[]}
          exitHref={back}
          feedback={call.result.feedback}
          nextHref={`${back}#goal`}
        />
      </div>
    );
  }

  // A still opens on the feedback, past the done mark the result opens on.
  return (
    <div data-still-enter={1}>
      <SpeechPlayerProvider voice={async () => ({ limit: null, status: "failed" })}>
        <ConversationResult
          ask={null}
          buddy={null}
          conversation={call}
          earned={[]}
          exitHref={back}
          nextHref={`${back}#goal`}
          result={call.result}
        />
      </SpeechPlayerProvider>
    </div>
  );
}
