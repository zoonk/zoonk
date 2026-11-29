import { useSyncExternalStore } from "react";

function subscribeToNothing(): () => void {
  return function unsubscribe() {
    // Nothing was listened to, so there's nothing to stop.
  };
}

/**
 * A value only the browser knows that doesn't change while the page is open, such as its address or
 * time zone. The server's stand-in draws first, so hydration matches, and the browser's follows.
 */
export function useBrowserValue<Value>(readBrowser: () => Value, readServer: () => Value): Value {
  return useSyncExternalStore(subscribeToNothing, readBrowser, readServer);
}
