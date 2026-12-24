"use client";

import { WritingView } from "@/components/library/writing-view";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { CLASS_NAME, toId, useSchoolPlace } from "./school-data";
import { SCHOOLS } from "./school-frame";

/** Something to write, with what to read before it. */
export function SomethingToWrite() {
  const t = useExtracted("schoolDemo");
  const { language } = useSchoolPlace();

  return (
    <SchoolApp at="/library">
      <PlaceChildPage
        back={{ href: "#", label: t("Library") }}
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton>
                {t({
                  description: "[button] Starts giving a class something to write.",
                  message: "Give it to {name}",
                  values: { name: CLASS_NAME },
                })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        title={t("One long recess or two?")}
      >
        <WritingView
          details={[]}
          place="US"
          school={{ crestUrl: null, name: SCHOOLS.riverbend.name }}
          task={{
            content: {
              kind: "opinion",
              request: t(
                "Your school may have one long recess or two short ones. Write to the principal: say which one you’d choose and why.",
              ),
              texts: [
                {
                  author: null,
                  source: null,
                  text: t(
                    "Room 12 had one recess after lunch, long enough to finish a game. By two o’clock, half the room was looking at the door.",
                  ),
                  textId: null,
                  title: t("What two classes tried"),
                },
              ],
              title: t("One long recess or two?"),
            },
            id: toId(1),
            itemId: toId(1),
            language,
            stage: null,
          }}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
