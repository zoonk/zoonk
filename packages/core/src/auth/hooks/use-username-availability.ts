"use client";

import { isUsernameSyntaxValid, normalizeUsername } from "@zoonk/auth/username-rules";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";

export type UsernameStatus = "idle" | "checking" | "available" | "taken" | "invalid";

const DEBOUNCE_MS = 300;

/** The name breaks a rule only the server knows, such as a reserved one. */
const NAME_REFUSED = 422;

export function useUsernameAvailability(currentUsername?: string | null) {
  const normalizedCurrentUsername = currentUsername ? normalizeUsername(currentUsername) : "";
  const [username, setUsername] = useState(normalizedCurrentUsername);

  const [availability, setAvailability] = useState<{
    username: string;
    status: UsernameStatus;
  } | null>(null);

  const [prevCurrentUsername, setPrevCurrentUsername] = useState(currentUsername);

  if (currentUsername !== prevCurrentUsername) {
    setPrevCurrentUsername(currentUsername);

    if (currentUsername) {
      setUsername(normalizedCurrentUsername);
    }
  }

  const setNormalizedUsername = (value: string) => {
    const normalized = normalizeUsername(value);

    if (normalized === username) {
      return;
    }

    setUsername(normalized);
    setAvailability(null);
  };

  useEffect(() => {
    if (!isUsernameSyntaxValid(username) || username === normalizedCurrentUsername) {
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      const { data: response, error } = await safeAsync(async () => {
        const { authClient } = await import("@zoonk/auth/client/username");

        return authClient.isUsernameAvailable({
          fetchOptions: { signal: controller.signal },
          username,
        });
      });

      if (controller.signal.aborted) {
        return;
      }

      // A check that got no answer about the name says nothing, and saving checks it again.
      if (error || (response.error && response.error.status !== NAME_REFUSED)) {
        setAvailability({ status: "idle", username });
        return;
      }

      setAvailability({ status: response.data?.available ? "available" : "taken", username });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [username, normalizedCurrentUsername]);

  const status = getUsernameStatus({ availability, normalizedCurrentUsername, username });

  return { setUsername: setNormalizedUsername, status, username };
}

function getUsernameStatus({
  availability,
  normalizedCurrentUsername,
  username,
}: {
  availability: { username: string; status: UsernameStatus } | null;
  normalizedCurrentUsername: string;
  username: string;
}): UsernameStatus {
  if (!username || username === normalizedCurrentUsername) {
    return "idle";
  }

  if (!isUsernameSyntaxValid(username)) {
    return "invalid";
  }

  return availability?.username === username ? availability.status : "checking";
}
