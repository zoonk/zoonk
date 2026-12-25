import { useState } from "react";

/**
 * Opens a part as soon as it's needed, and leaves it open after. A part open only while it's needed
 * would close on the first letter of what it was opened for.
 */
export function useStaysOpen(isNeeded: boolean) {
  const [isOpen, setIsOpen] = useState(isNeeded);

  if (isNeeded && !isOpen) {
    setIsOpen(true);
  }

  return [isOpen, setIsOpen] as const;
}
