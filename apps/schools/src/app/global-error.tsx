"use client";

import { GlobalErrorPage } from "@zoonk/learner-web/components/errors/global-error-page";
import { lazy } from "react";
import "./base.css";

const PAGE_TITLE = "Zoonk for Schools";

const Content = lazy(() => import("@/components/errors/global-error-content"));

export default function GlobalError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <GlobalErrorPage {...props} content={Content} title={PAGE_TITLE} />;
}
