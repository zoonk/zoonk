import { useState } from "react";

/**
 * Opens a part each time there's a new reason to (`asked`), and leaves closing it to the person. A
 * part open only while it's needed would close on the first letter of what it was opened for.
 */
export function useStaysOpen(asked: number | false) {
  const [isOpen, setIsOpen] = useState(asked !== false);
  const [last, setLast] = useState(asked);

  if (asked !== last) {
    setLast(asked);
    setIsOpen(isOpen || asked !== false);
  }

  return [isOpen, setIsOpen] as const;
}
