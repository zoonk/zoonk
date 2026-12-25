import { mapJsonStrings } from "@zoonk/utils/json";
import { type CaptureResult, type PostHogConfig } from "posthog-js";

/**
 * `%40` is the "@" of an address inside a URL, and `%2540` of one inside a URL that URL carries. The
 * lookbehind tries each run of characters once, so a long data URL stays cheap.
 */
const EMAIL =
  /(?<![\p{L}\p{M}\p{N}._%+'-])[\p{L}\p{M}\p{N}._%+'-]+(?:@|%(?:25)*40)[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+/giu;

/** Where the recorder puts a stylesheet's whole text, about 500 KB of ours, which names nobody. */
const STYLESHEET_ATTRIBUTE = "_cssText";

function maskEmails(text: string): string {
  return text.replaceAll(EMAIL, "[email]");
}

/** A replay's own data arrives here compressed, where a match would corrupt it. */
function maskEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event || event.event === "$snapshot") {
    return event;
  }

  const properties = Object.fromEntries(
    Object.entries(event.properties).map(([key, value]) => [
      key,
      mapJsonStrings(value, maskEmails),
    ]),
  );

  return { ...event, properties };
}

/**
 * Replays already hide what's typed in fields; these hide the emails a page shows. The recorder
 * reads one text node at a time, so an address split across elements has to be an `EmailAddress`.
 */
export const EMAIL_MASKING = {
  before_send: maskEvent,
  session_recording: {
    maskAttributeFn: (name, value) => (name === STYLESHEET_ATTRIBUTE ? value : maskEmails(value)),
    maskCapturedNetworkRequestFn: (request) => ({ ...request, name: maskEmails(request.name) }),
    maskTextFn: (text) => maskEmails(text),
    maskTextSelector: "*",
  },
} satisfies Partial<PostHogConfig>;
