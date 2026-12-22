"use client";

import { reloadOnAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { useEffect } from "react";

export function AuthChangeReload() {
  useEffect(() => reloadOnAuthChange(), []);

  return null;
}
