"use client";

import {
  MaterialIntentScreen,
  MaterialQuestions,
  ReadDraft,
} from "@zoonk/learn/onboarding/after-send-screens";
import { provideAfterSendScreens } from "@zoonk/learn/onboarding/load-after-send";

provideAfterSendScreens({ MaterialIntentScreen, MaterialQuestions, ReadDraft });

export { StartClient } from "./start-client";
