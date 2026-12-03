package com.zoonk.android.feature.focustest

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.setup.FinishFailed
import com.zoonk.android.feature.onboarding.setup.SetupContent
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.feature.plan.GoalDateKind
import com.zoonk.android.feature.plan.PlanEffectDiff
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.FocusTest
import com.zoonk.api.models.FocusTestFocus
import com.zoonk.api.models.FocusTestFocusRow
import com.zoonk.api.models.FocusTestSessionQuestions
import com.zoonk.api.models.FocusTestSubject
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanChangeDecisionInput

/** What the result can do on a plan that's already the learner's: answer its proposal, change its focus, pause its questions. */
internal class PlanControls(
    val answer: ProposalAnswer?,
    val repriced: PlanChange?,
    val deciding: PlanChangeDecisionInput.Status?,
    val failed: Boolean,
    val onDecide: (PlanChange, PlanChangeDecisionInput.Status) -> Unit,
    val onChangeFocus: () -> Unit,
    val questions: SessionQuestionsModel,
)

/** A proposal still waiting for the learner's answer, which then is the screen's question. */
internal fun FocusTestFocus.waitingProposal(plan: PlanControls?): PlanChange? =
    (plan?.repriced ?: proposal)?.takeIf { plan != null && plan.answer == null && state == FocusTestFocus.State.PROPOSED && it.canApply }

/** The test's result: where to focus, or where the plan starts. On a plan, a proposal asks first. */
@Composable
internal fun ColumnScope.FocusTestCheckpoint(
    test: FocusTest,
    plan: PlanControls?,
    canContinue: Boolean,
    pressed: Pressed?,
    failed: Boolean,
    onDone: () -> Unit,
    onContinueTest: () -> Unit,
) {
    val checkpoint = test.checkpoint ?: return
    val focus = checkpoint.focus?.takeIf { it.rows.isNotEmpty() }
    val proposal = focus?.waitingProposal(plan)
    if (plan != null && focus != null && proposal != null) {
        FocusProposal(focus.rows, test.subjects, proposal, plan)
        return
    }

    val lessons = checkpoint.lessonsSkipped.toInt()
    val answer = plan?.answer
    SetupContent {
        TestHeader(title = resultTitle(focus, lessons), description = answer?.let { outcomeLine(it) }, announced = answer != null)
        if (plan != null && answer != null) Undo(answer, plan)
        if (focus != null) {
            FocusSubjects(focus.rows, test.subjects)
            if (lessons > 0) Note(pluralStringResource(R.plurals.focustest_also_skips, lessons, lessons))
        }
        OtherSubjects(focus?.rows?.map { it.subject.key }.orEmpty(), test.subjects)
        if (plan != null) {
            PlanRows(
                test,
                plan,
                focus?.takeIf { it.state != FocusTestFocus.State.IF_TIME_SHORT },
                sitsNow = canContinue,
                pressed = pressed,
                onContinueTest = onContinueTest,
            )
        }
        OnboardingActions {
            FinishFailed(failed || plan?.failed == true)
            TaskActions { main ->
                Button(busy = pressed == Pressed.Main, onClick = onDone, modifier = main, enabled = pressed != Pressed.Other) {
                    Text(stringResource(if (plan == null) R.string.focustest_continue else R.string.focustest_done))
                }
            }
        }
    }
}

/** Main's `useResultWords().title`: the headline is the result; a plan that doesn't follow the focus only hears the test's suggestion. */
@Composable
private fun resultTitle(
    focus: FocusTestFocus?,
    lessons: Int,
): String {
    if (focus == null) {
        return if (lessons > 0) {
            pluralStringResource(R.plurals.focustest_title_skips, lessons, lessons)
        } else {
            stringResource(R.string.focustest_title_basics)
        }
    }
    val count = focus.rows.size
    val suggested = focus.state == FocusTestFocus.State.HAND_PICKED || focus.state == FocusTestFocus.State.DECLINED
    return pluralStringResource(if (suggested) R.plurals.focustest_title_suggests else R.plurals.focustest_title_focus, count, count)
}

/** What the plan already does with the focus, in its row's sheet; a focus the plan hasn't taken has nothing to say. */
@Composable
private fun planLine(state: FocusTestFocus.State): String? =
    when (state) {
        FocusTestFocus.State.CURRENT -> stringResource(R.string.focustest_result_current)
        FocusTestFocus.State.HAND_PICKED -> stringResource(R.string.focustest_result_hand_picked)
        FocusTestFocus.State.DECLINED -> stringResource(R.string.focustest_result_declined)
        else -> null
    }

/** Main's `usePlanFocusChip`: what the plan's focus is now, beside its row. */
@Composable
private fun planChip(focus: FocusTestFocus): String? =
    when (focus.state) {
        FocusTestFocus.State.CURRENT -> {
            val count = focus.rows.size
            if (count == 1) {
                stringResource(R.string.focustest_chip_current_single)
            } else {
                pluralStringResource(R.plurals.focustest_chip_current, count, count)
            }
        }

        FocusTestFocus.State.HAND_PICKED -> {
            stringResource(R.string.focustest_chip_hand_picked)
        }

        FocusTestFocus.State.DECLINED -> {
            stringResource(R.string.focustest_chip_declined)
        }

        else -> {
            null
        }
    }

/** The test asking before it changes a plan the learner already has; the diff says what "Update my plan" does. */
@Composable
private fun ColumnScope.FocusProposal(
    rows: List<FocusTestFocusRow>,
    subjects: List<FocusTestSubject>,
    proposal: PlanChange,
    plan: PlanControls,
) {
    val pending = plan.deciding != null
    SetupContent {
        TestHeader(stringResource(R.string.focustest_proposal_title), stringResource(R.string.focustest_proposal_picked))
        FocusSubjects(rows, subjects)
        PlanEffectDiff(proposal.effect, dateKind = GoalDateKind.Exam, repriced = plan.repriced != null)
        OnboardingActions {
            FinishFailed(plan.failed)
            TaskActions { main ->
                OutlinedButton(
                    onClick = { plan.onDecide(proposal, PlanChangeDecisionInput.Status.DECLINED) },
                    busy = plan.deciding == PlanChangeDecisionInput.Status.DECLINED,
                    enabled = !pending,
                ) {
                    Text(stringResource(R.string.focustest_not_now))
                }
                Button(
                    onClick = { plan.onDecide(proposal, PlanChangeDecisionInput.Status.APPLIED) },
                    modifier = main,
                    busy = plan.deciding == PlanChangeDecisionInput.Status.APPLIED,
                    enabled = !pending,
                ) {
                    Text(stringResource(R.string.focustest_update_plan))
                }
            }
        }
    }
}

/** What the learner's answer to the proposal did, in place of the result's line. */
@Composable
private fun outcomeLine(answer: ProposalAnswer): String =
    stringResource(
        when (answer.status) {
            PlanChangeDecisionInput.Status.APPLIED -> R.string.focustest_proposal_applied
            PlanChangeDecisionInput.Status.UNDONE -> R.string.focustest_proposal_undone
            else -> R.string.focustest_proposal_declined
        },
    )

@Composable
private fun Undo(
    answer: ProposalAnswer,
    plan: PlanControls,
) {
    if (answer.status != PlanChangeDecisionInput.Status.APPLIED || !answer.change.canUndo) return
    TextButton(
        onClick = { plan.onDecide(answer.change, PlanChangeDecisionInput.Status.UNDONE) },
        edge = ButtonEdge.Start,
        busy = plan.deciding == PlanChangeDecisionInput.Status.UNDONE,
        leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
    ) {
        Text(stringResource(R.string.focustest_undo))
    }
}

/** The learner's choices about the result on their plan, each a row that opens a sheet. */
@Composable
private fun PlanRows(
    test: FocusTest,
    plan: PlanControls,
    focus: FocusTestFocus?,
    sitsNow: Boolean,
    pressed: Pressed?,
    onContinueTest: () -> Unit,
) {
    val questions = plan.questions.shown(test)
    val asks = questions != FocusTestSessionQuestions.OFF

    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        focus?.let {
            SheetRow(
                R.drawable.ic_target,
                stringResource(R.string.focustest_plan_focus),
                trailing = planChip(it)?.let { chip -> { Eyebrow(chip) } },
            ) {
                planLine(it.state)?.let { line -> Note(line) }
                OutlinedButton(onClick = plan.onChangeFocus, modifier = Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.focustest_change_focus))
                }
            }
        }
        if (asks || sitsNow) {
            if (focus != null) ListDivider()
            val count = test.offer?.questions?.takeIf { sitsNow && it > 0 }
            SheetRow(
                R.drawable.ic_playlist_add,
                stringResource(R.string.focustest_more_questions),
                trailing = count?.let { { Text(it.toString()) } },
            ) {
                if (asks) SessionQuestionsSwitch(test, plan, questions)
                if (sitsNow) {
                    OutlinedButton(
                        busy = pressed == Pressed.Other,
                        onClick = onContinueTest,
                        modifier = Modifier.fillMaxWidth(),
                        enabled = pressed != Pressed.Main,
                        size = ButtonSize.Large,
                    ) { Text(stringResource(R.string.focustest_answer_more)) }
                }
            }
        }
    }
}

@Composable
private fun SessionQuestionsSwitch(
    test: FocusTest,
    plan: PlanControls,
    questions: FocusTestSessionQuestions,
) {
    val on = questions != FocusTestSessionQuestions.PAUSED

    Column {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            ListRow(
                headline = { Text(stringResource(R.string.focustest_session_questions)) },
                modifier =
                    Modifier.toggleable(
                        value = on,
                        enabled = !plan.questions.saving,
                        role = Role.Switch,
                        onValueChange = { plan.questions.set(test, it) },
                    ),
                supporting = { Text(stringResource(R.string.focustest_session_questions_when)) },
                trailing = { Switch(checked = on, onCheckedChange = null, enabled = !plan.questions.saving) },
            )
        }
        FinishFailed(plan.questions.failed(test))
    }
}

/** Every subject, in the notice's order, as TalkBack hears what the test found on it so far. */
@Composable
internal fun subjectStateText(subject: FocusTestSubject): String? =
    when (subject.state) {
        FocusTestSubject.State.UNKNOWN_DEFAULT_OPEN_API, FocusTestSubject.State.NOT_ASKED -> {
            null
        }

        FocusTestSubject.State.ANSWERED -> {
            val chosen = (subject.asked - subject.dontKnow).toInt()
            if (chosen == 0) {
                stringResource(R.string.focustest_not_known_yet)
            } else {
                pluralStringResource(R.plurals.focustest_subject_right, subject.right.toInt(), subject.right.toInt(), chosen)
            }
        }

        FocusTestSubject.State.NOT_CHECKED -> {
            stringResource(
                when (subject.part) {
                    FocusTestSubject.Part.UNKNOWN_DEFAULT_OPEN_API -> return null
                    FocusTestSubject.Part.WRITTEN -> R.string.focustest_written_not_checked
                    FocusTestSubject.Part.LISTENING -> R.string.focustest_listening_not_checked
                    FocusTestSubject.Part.SPEAKING -> R.string.focustest_speaking_not_checked
                    FocusTestSubject.Part.PRACTICAL, null -> R.string.focustest_practical_not_checked
                },
            )
        }
    }
