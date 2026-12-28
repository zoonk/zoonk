import { isPlainObject } from "@zoonk/utils/json";
import { maskPrivateText } from "@zoonk/utils/mask-private-text";
import { type CaptureResult, type PostHogConfig, type Properties } from "posthog-js";

/** Where the recorder puts a stylesheet's whole text, about 500 KB of ours, which names nobody. */
const STYLESHEET_ATTRIBUTE = "_cssText";

/** A heatmap keys its clicks by the page's address. */
function maskProperties(properties: Properties): Properties {
  return Object.fromEntries(
    Object.entries(properties).map(([key, value]) => [maskPrivateText(key), maskValue(value)]),
  );
}

function maskValue(value: unknown): unknown {
  if (typeof value === "string") {
    return maskPrivateText(value);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => maskValue(entry));
  }

  return isPlainObject(value) ? maskProperties(value) : value;
}

/** A replay's own data arrives here compressed, where a match would corrupt it. */
function maskEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event || event.event === "$snapshot") {
    return event;
  }

  return {
    ...event,
    ...(event.$set && { $set: maskProperties(event.$set) }),
    ...(event.$set_once && { $set_once: maskProperties(event.$set_once) }),
    properties: maskProperties(event.properties),
  };
}

/**
 * Replays already hide what's typed in fields; these hide the emails a page shows and the typed words
 * its links and address carry. The recorder reads one text node at a time, so an email split across
 * elements has to be an `EmailAddress`.
 */
export const PRIVATE_TEXT_MASKING = {
  before_send: maskEvent,
  session_recording: {
    maskAttributeFn: (name, value) =>
      name === STYLESHEET_ATTRIBUTE ? value : maskPrivateText(value),
    maskCapturedNetworkRequestFn: (request) => ({
      ...request,
      name: maskPrivateText(request.name),
    }),
    maskTextFn: (text) => maskPrivateText(text),
    maskTextSelector: "*",
  },
} satisfies Partial<PostHogConfig>;
