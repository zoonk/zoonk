"use client";

import { useEffect, useRef, useState } from "react";

type Picked = { file: File; preview: string };

/** A file they chose, with an address to draw it by, let go of once it's no longer drawn. */
export function usePickedFile() {
  const [picked, setPicked] = useState<Picked | null>(null);
  const held = useRef<string | null>(null);

  const hold = (preview: string | null) => {
    if (held.current) {
      URL.revokeObjectURL(held.current);
    }

    held.current = preview;
  };

  useEffect(
    () => () => {
      if (held.current) {
        URL.revokeObjectURL(held.current);
      }
    },
    [],
  );

  return {
    file: picked?.file ?? null,
    preview: picked?.preview ?? null,
    setFile: (file: File | null) => {
      const preview = file && URL.createObjectURL(file);
      hold(preview);
      setPicked(file && preview ? { file, preview } : null);
    },
  };
}
