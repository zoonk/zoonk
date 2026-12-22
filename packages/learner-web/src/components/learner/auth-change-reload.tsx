"use client";

import { useEffect } from "react";
import { reloadOnAuthChange } from "../../lib/auth/auth-change";

export function AuthChangeReload() {
  useEffect(() => reloadOnAuthChange(), []);

  return null;
}
