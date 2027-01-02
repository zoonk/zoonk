import { eslintCompatPlugin } from "@oxlint/plugins";
import adminRead from "./rules/admin-read.js";
import appLink from "./rules/app-link.js";
import barDecidesSize from "./rules/bar-decides-size.js";
import buddyInAsk from "./rules/buddy-in-ask.js";
import cachedSchoolRead from "./rules/cached-school-read.js";
import callerSlotWins from "./rules/caller-slot-wins.js";
import contractRows from "./rules/contract-rows.js";
import disableReason from "./rules/disable-reason.js";
import focusVisibleOutlineStyle from "./rules/focus-visible-outline-style.js";
import heldPressControl from "./rules/held-press-control.js";
import mainActionInBar from "./rules/main-action-in-bar.js";
import motionReducedForm from "./rules/motion-reduced-form.js";
import noAppDatabase from "./rules/no-app-database.js";
import noBareHookWait from "./rules/no-bare-hook-wait.js";
import noBareHyphens from "./rules/no-bare-hyphens.js";
import noCurrentPromptVersion from "./rules/no-current-prompt-version.js";
import noCustomRetry from "./rules/no-custom-retry.js";
import noDynamicTranslationKey from "./rules/no-dynamic-translation-key.js";
import noEffectNavigation from "./rules/no-effect-navigation.js";
import noGetExtractedInPromise from "./rules/no-get-extracted-in-promise.js";
import noHandMadeFold from "./rules/no-hand-made-fold.js";
import noHandMadeFormat from "./rules/no-hand-made-format.js";
import noHandMadePanel from "./rules/no-hand-made-panel.js";
import noHandPlacedIconButton from "./rules/no-hand-placed-icon-button.js";
import noHardcodedAriaLabel from "./rules/no-hardcoded-aria-label.js";
import noInstantOptOut from "./rules/no-instant-opt-out.js";
import noLongWait from "./rules/no-long-wait.js";
import noNetworkIdle from "./rules/no-network-idle.js";
import noObjectParamsInCache from "./rules/no-object-params-in-cache.js";
import noOfficialExamText from "./rules/no-official-exam-text.js";
import noOwnZoonkInTeams from "./rules/no-own-zoonk-in-teams.js";
import noPageTopSpacing from "./rules/no-page-top-spacing.js";
import noPlainSchoolTables from "./rules/no-plain-school-tables.js";
import noPlusBadge from "./rules/no-plus-badge.js";
import noPromptWording from "./rules/no-prompt-wording.js";
import noShortTestWait from "./rules/no-short-test-wait.js";
import noSilentCatch from "./rules/no-silent-catch.js";
import noTFunctionAsArgument from "./rules/no-t-function-as-argument.js";
import noUncaughtTransitionAwait from "./rules/no-uncaught-transition-await.js";
import noValuelessSearchParam from "./rules/no-valueless-search-param.js";
import noWordmark from "./rules/no-wordmark.js";
import noWorkflowAiTask from "./rules/no-workflow-ai-task.js";
import oneAnswerOption from "./rules/one-answer-option.js";
import oneGlyphButton from "./rules/one-glyph-button.js";
import oneQuestionActionBar from "./rules/one-question-action-bar.js";
import oneSoundPlayer from "./rules/one-sound-player.js";
import oneStage from "./rules/one-stage.js";
import oneStartNote from "./rules/one-start-note.js";
import orderedSort from "./rules/ordered-sort.js";
import paddingAroundMultilineStatements from "./rules/padding-around-multiline-statements.js";
import quietOtherAction from "./rules/quiet-other-action.js";
import rowDrawsChevron from "./rules/row-draws-chevron.js";
import shortcutKeys from "./rules/shortcut-keys.js";
import staticFailureOperation from "./rules/static-failure-operation.js";
import storyNotDialog from "./rules/story-not-dialog.js";
import stripePriceLookupKey from "./rules/stripe-price-lookup-key.js";
import tailwindCanonicalClasses from "./rules/tailwind-canonical-classes.js";
import teamsDoors from "./rules/teams-doors.js";
import teamsMatching from "./rules/teams-matching.js";
import uncheckedActionInput from "./rules/unchecked-action-input.js";
import uniqueSiblingKeys from "./rules/unique-sibling-keys.js";
import visibleMistakes from "./rules/visible-mistakes.js";
import wholeOrder from "./rules/whole-order.js";

/** @public */
export default eslintCompatPlugin({
  meta: { name: "zoonk" },
  rules: {
    "admin-read": adminRead,
    "app-link": appLink,
    "bar-decides-size": barDecidesSize,
    "buddy-in-ask": buddyInAsk,
    "cached-school-read": cachedSchoolRead,
    "caller-slot-wins": callerSlotWins,
    "contract-rows": contractRows,
    "disable-reason": disableReason,
    "focus-visible-outline-style": focusVisibleOutlineStyle,
    "held-press-control": heldPressControl,
    "main-action-in-bar": mainActionInBar,
    "motion-reduced-form": motionReducedForm,
    "no-app-database": noAppDatabase,
    "no-bare-hook-wait": noBareHookWait,
    "no-bare-hyphens": noBareHyphens,
    "no-current-prompt-version": noCurrentPromptVersion,
    "no-custom-retry": noCustomRetry,
    "no-dynamic-translation-key": noDynamicTranslationKey,
    "no-effect-navigation": noEffectNavigation,
    "no-get-extracted-in-promise": noGetExtractedInPromise,
    "no-hand-made-fold": noHandMadeFold,
    "no-hand-made-format": noHandMadeFormat,
    "no-hand-made-panel": noHandMadePanel,
    "no-hand-placed-icon-button": noHandPlacedIconButton,
    "no-hardcoded-aria-label": noHardcodedAriaLabel,
    "no-instant-opt-out": noInstantOptOut,
    "no-long-wait": noLongWait,
    "no-network-idle": noNetworkIdle,
    "no-object-params-in-cache": noObjectParamsInCache,
    "no-official-exam-text": noOfficialExamText,
    "no-own-zoonk-in-teams": noOwnZoonkInTeams,
    "no-page-top-spacing": noPageTopSpacing,
    "no-plain-school-tables": noPlainSchoolTables,
    "no-plus-badge": noPlusBadge,
    "no-prompt-wording": noPromptWording,
    "no-short-test-wait": noShortTestWait,
    "no-silent-catch": noSilentCatch,
    "no-t-function-as-argument": noTFunctionAsArgument,
    "no-uncaught-transition-await": noUncaughtTransitionAwait,
    "no-valueless-search-param": noValuelessSearchParam,
    "no-wordmark": noWordmark,
    "no-workflow-ai-task": noWorkflowAiTask,
    "one-answer-option": oneAnswerOption,
    "one-glyph-button": oneGlyphButton,
    "one-question-action-bar": oneQuestionActionBar,
    "one-sound-player": oneSoundPlayer,
    "one-stage": oneStage,
    "one-start-note": oneStartNote,
    "ordered-sort": orderedSort,
    "padding-around-multiline-statements": paddingAroundMultilineStatements,
    "quiet-other-action": quietOtherAction,
    "row-draws-chevron": rowDrawsChevron,
    "shortcut-keys": shortcutKeys,
    "static-failure-operation": staticFailureOperation,
    "story-not-dialog": storyNotDialog,
    "stripe-price-lookup-key": stripePriceLookupKey,
    "tailwind-canonical-classes": tailwindCanonicalClasses,
    "teams-doors": teamsDoors,
    "teams-matching": teamsMatching,
    "unchecked-action-input": uncheckedActionInput,
    "unique-sibling-keys": uniqueSiblingKeys,
    "visible-mistakes": visibleMistakes,
    "whole-order": wholeOrder,
  },
});
