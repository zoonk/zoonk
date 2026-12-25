"use client";

import {
  GlobalErrorPage,
  type GlobalErrorProps,
} from "@zoonk/learner-web/components/errors/global-error-page";
import { lazy } from "react";
import "./base.css";

const Content = lazy(() => import("@/components/errors/global-error-content"));

export default function GlobalError(props: GlobalErrorProps) {
  return <GlobalErrorPage {...props} content={Content} title="Zoonk for Schools" />;
}
