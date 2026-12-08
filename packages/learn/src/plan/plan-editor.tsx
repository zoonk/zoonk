"use client";

import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import {
  SidePanel,
  SidePanelContent,
  SidePanelHeader,
  SidePanelTitle,
} from "@zoonk/ui/components/side-panel";
import { useIsMobile } from "@zoonk/ui/hooks/use-mobile";
import { useExtracted } from "next-intl";
import { RequestScope } from "./layout-shared";
import { PlanActivities } from "./plan-activities";
import { PlanAim } from "./plan-aim";
import { PlanAudienceChoice, usePlanAudienceChoice } from "./plan-audience";
import { PlanBases } from "./plan-bases";
import { PlanCountry } from "./plan-country";
import { PlanEditorChange } from "./plan-editor-change";
import { PlanEditorChangeProvider } from "./plan-editor-change-context";
import {
  type PlanEditorSection,
  findSectionControl,
  getEditorSectionId,
} from "./plan-editor-sections";
import { PlanExamChoices } from "./plan-exam-choices";
import { PlanLanguage } from "./plan-language";
import { PlanLanguageFocus } from "./plan-language-focus";
import { PlanReadingScript } from "./plan-reading-script";
import { PlanSchedule } from "./plan-schedule";
import { PlanTools } from "./plan-tools";
import { PlanWrittenPractice } from "./written-cadence";

const SECTION_CLASS = "flex flex-col gap-7 empty:hidden";

type AudienceChoice = ReturnType<typeof usePlanAudienceChoice>;

function EditorSections({ audience }: { audience: AudienceChoice }) {
  return (
    <>
      <RequestScope name="aim">
        <PlanAim />
      </RequestScope>
      <RequestScope name="languageFocus">
        <PlanLanguageFocus />
      </RequestScope>
      <RequestScope name="schedule">
        <PlanSchedule />
      </RequestScope>
      <div className={SECTION_CLASS} id={getEditorSectionId("choices")}>
        <RequestScope name="choices">
          <PlanExamChoices />
        </RequestScope>
      </div>
      <RequestScope name="bases">
        <PlanBases />
      </RequestScope>
      <div className={SECTION_CLASS} id={getEditorSectionId("language")}>
        <RequestScope name="language">
          <PlanLanguage />
          <PlanReadingScript />
        </RequestScope>
      </div>
      <div className={SECTION_CLASS} id={getEditorSectionId("country")}>
        <RequestScope name="country">
          <PlanCountry />
        </RequestScope>
      </div>
      <div className={SECTION_CLASS} id={getEditorSectionId("audience")}>
        <RequestScope name="audience">
          <PlanAudienceChoice {...audience} />
        </RequestScope>
      </div>
      <div className={SECTION_CLASS} id={getEditorSectionId("practice")}>
        <RequestScope name="practice">
          <PlanActivities />
        </RequestScope>
      </div>
      <RequestScope name="written">
        <PlanWrittenPractice />
      </RequestScope>
      <RequestScope name="tools">
        <PlanTools />
      </RequestScope>
    </>
  );
}

type EditorFrameProps = {
  audience: AudienceChoice;
  initialFocus: () => HTMLElement | true;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

function EditorPanel({ audience, initialFocus, onOpenChange, open }: EditorFrameProps) {
  const t = useExtracted();

  return (
    <SidePanel onOpenChange={onOpenChange} open={open}>
      <SidePanelContent
        className="gap-0 shadow-none data-[side=right]:w-full data-[side=right]:sm:max-w-104"
        initialFocus={initialFocus}
        side="right"
      >
        <SidePanelHeader closeLabel={t("Close")}>
          <SidePanelTitle>{t("Adjust plan")}</SidePanelTitle>
        </SidePanelHeader>

        <div className="scroll-hairline-t flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-6 pt-4 pb-8 *:shrink-0">
          <EditorSections audience={audience} />
        </div>

        <RequestScope name="change">
          <PlanEditorChange placement="panel" />
        </RequestScope>
      </SidePanelContent>
    </SidePanel>
  );
}

function EditorSheet({ audience, initialFocus, onOpenChange, open }: EditorFrameProps) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      {/* Its full height from the start: docked at the bottom, a sheet that grew with a revealed
      field or a save's note would push its title and every field above up under the finger. */}
      <DrawerPopup className="h-full" initialFocus={initialFocus}>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{t("Adjust plan")}</DrawerTitle>
        </DrawerHeader>

        <DrawerContent className="flex min-h-0 flex-1 flex-col gap-7 pt-2 *:shrink-0 has-[+div[data-slot=drawer-footer]]:border-b-0">
          <EditorSections audience={audience} />
        </DrawerContent>

        <RequestScope name="change">
          <PlanEditorChange placement="foot" />
        </RequestScope>
      </DrawerPopup>
    </Drawer>
  );
}

export function PlanEditor({
  onOpenChange,
  open,
  section = null,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  section?: PlanEditorSection | null;
}) {
  const isPhone = useIsMobile();
  const audience = usePlanAudienceChoice(open);
  const initialFocus = () => (section && findSectionControl(section)) || true;
  const props = { audience, initialFocus, onOpenChange, open };

  // The change a save made lives above the sheet/panel switch, so a resize mid-save shows it in the
  // frame it brings.
  return (
    <PlanEditorChangeProvider open={open}>
      {isPhone ? <EditorSheet {...props} /> : <EditorPanel {...props} />}
    </PlanEditorChangeProvider>
  );
}
