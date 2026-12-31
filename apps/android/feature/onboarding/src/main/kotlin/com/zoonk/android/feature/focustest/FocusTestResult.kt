package com.zoonk.android.feature.focustest

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.setup.FinishFailed
import com.zoonk.android.feature.onboarding.setup.SetupContent
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.feature.stages.PlanEffectDiff
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.MutedText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.FocusTest
import com.zoonk.api.models.FocusTestFocus
import com.zoonk.api.models.FocusTestSubject
import com.zoonk.api.models.PathPlanChangeDecisionInput
import com.zoonk.api.models.PlanChange

/** What the result can do on a plan that's already the learner's: answer its proposal and, once it's set up, change its focus. */
internal class PlanControls(
    val answer: ProposalAnswer?,
    val repriced: PlanChange?,
    val deciding: PathPlanChangeDecisionInput.Status?,
    val failed: Boolean,
    val onDecide: (PlanChange, PathPlanChangeDecisionInput.Status) -> Unit,
    val onChangeFocus: (() -> Unit)?,
)

/** A proposal still waiting for the learner's answer, which then is the screen's question. */
internal fun FocusTestFocus.waitingProposal(plan: PlanControls?): PlanChange? =
    (plan?.repriced ?: proposal)?.takeIf { plan != null && plan.answer == null && state == FocusTestFocus.State.PROPOSED && it.canApply }

/** The test's result: where to focus, or where the plan starts. On a plan, a proposal asks first. */
@Composable
internal fun ColumnScope.FocusTestCheckpoint(
    test: FocusTest,
    plan: PlanControls?,
    pressed: Pressed?,
    failed: Boolean,
    onDone: () -> Unit,
    onContinueTest: () -> Unit,
) {
    val checkpoint = test.checkpoint ?: return
    val focus = checkpoint.focus?.takeIf { it.rows.isNotEmpty() }?.afterAnswer(plan?.answer)
    val proposal = focus?.waitingProposal(plan)
    if (plan != null && focus != null && proposal != null) {
        FocusProposal(focus, test.subjects, proposal, plan)
        return
    }

    val lessons = checkpoint.lessonsSkipped.toInt()
    val answer = plan?.answer
    // "Your plan stays as it was" would deny the lessons it just skipped.
    val said = answer?.takeUnless { it.status == PathPlanChangeDecisionInput.Status.DECLINED && lessons > 0 }
    SetupContent {
        val earlier = if (checkpoint.fromEarlierAnswers) stringResource(R.string.focustest_from_earlier_answers) else null
        TestHeader(
            title = resultTitle(focus, lessons),
            description = said?.let { outcomeLine(it) } ?: earlier,
            announced = said != null,
        )
        if (plan != null && answer != null) Undo(answer, plan)
        if (focus != null) {
            FocusComparison(focus, test.subjects, applied = answer?.status == PathPlanChangeDecisionInput.Status.APPLIED)
            if (lessons > 0) {
                FocusFact(
                    stringResource(R.string.focustest_plan_skips),
                    pluralStringResource(R.plurals.focustest_lessons, lessons, lessons),
                )
            }
        }
        OtherSubjects(focus?.rows?.map { it.subject.key }.orEmpty(), test.subjects)
        if (plan != null) {
            PlanRows(
                test,
                plan,
                focus,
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

/** Once the learner says no, as the next read will say it: the plan didn't take it. */
private fun FocusTestFocus.afterAnswer(answer: ProposalAnswer?): FocusTestFocus =
    when {
        answer == null || answer.status == PathPlanChangeDecisionInput.Status.APPLIED -> this
        currentSubjects.isNullOrEmpty() -> copy(state = FocusTestFocus.State.DECLINED)
        else -> copy(state = FocusTestFocus.State.HAND_PICKED)
    }

/** What the plan does, under its small label. */
@Composable
private fun FocusFact(
    label: String,
    fact: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        MutedText(label)
        Text(fact, fontWeight = FontWeight.Medium)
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

@Composable
private fun ColumnScope.FocusComparison(
    focus: FocusTestFocus,
    subjects: List<FocusTestSubject>,
    applied: Boolean = false,
) {
    FocusSubjects(focus.rows, subjects)
    if (!applied && !focus.currentSubjects.isNullOrEmpty()) {
        FocusFact(stringResource(R.string.focustest_plan_focus), formatList(focus.currentSubjects.orEmpty(), currentLocale()))
    }
}

/** The test asking before it changes a plan the learner already has; the diff says what "Update my plan" does. */
@Composable
private fun ColumnScope.FocusProposal(
    focus: FocusTestFocus,
    subjects: List<FocusTestSubject>,
    proposal: PlanChange,
    plan: PlanControls,
) {
    val pending = plan.deciding != null
    SetupContent {
        TestHeader(stringResource(R.string.focustest_proposal_title), stringResource(R.string.focustest_proposal_picked))
        FocusComparison(focus, subjects)
        PlanEffectDiff(proposal.effect, repriced = plan.repriced != null)
        OnboardingActions {
            FinishFailed(plan.failed)
            TaskActions { main ->
                QuietAction(
                    onClick = { plan.onDecide(proposal, PathPlanChangeDecisionInput.Status.DECLINED) },
                    busy = plan.deciding == PathPlanChangeDecisionInput.Status.DECLINED,
                    enabled = !pending,
                ) {
                    Text(stringResource(R.string.focustest_not_now))
                }
                Button(
                    onClick = { plan.onDecide(proposal, PathPlanChangeDecisionInput.Status.APPLIED) },
                    modifier = main,
                    busy = plan.deciding == PathPlanChangeDecisionInput.Status.APPLIED,
                    enabled = !pending,
                ) {
                    Text(stringResource(R.string.plan_apply))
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
            PathPlanChangeDecisionInput.Status.APPLIED -> R.string.focustest_proposal_applied
            PathPlanChangeDecisionInput.Status.UNDONE -> R.string.focustest_proposal_undone
            else -> R.string.focustest_proposal_declined
        },
    )

/** Main's small outlined Undo beside the answer's line, in the page. */
@Composable
@Suppress("LoudOtherAction") // In the page, not the bar.
private fun Undo(
    answer: ProposalAnswer,
    plan: PlanControls,
) {
    if (answer.status != PathPlanChangeDecisionInput.Status.APPLIED || !answer.change.canUndo) return
    OutlinedButton(
        onClick = { plan.onDecide(answer.change, PathPlanChangeDecisionInput.Status.UNDONE) },
        busy = plan.deciding == PathPlanChangeDecisionInput.Status.UNDONE,
        leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
        size = ButtonSize.Small,
    ) {
        Text(stringResource(R.string.focustest_undo))
    }
}

/** The learner's choices about the result on their plan, each a row that opens a sheet. */
@Composable
@Suppress("LoudOtherAction") // Its buttons sit in the page, not the bar.
private fun PlanRows(
    test: FocusTest,
    plan: PlanControls,
    focus: FocusTestFocus?,
    pressed: Pressed?,
    onContinueTest: () -> Unit,
) {
    // A goal still being set up has no plan page to choose a focus on yet.
    val focusRow = focus?.takeIf { plan.onChangeFocus != null }

    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        focusRow?.let {
            SheetRow(
                R.drawable.ic_my_location,
                stringResource(if (it.currentSubjects.isNullOrEmpty()) R.string.focustest_plan_focus else R.string.focustest_change_focus),
                trailing = planChip(it)?.let { chip -> { Eyebrow(chip) } },
            ) {
                planLine(it.state)?.let { line -> MutedText(line) }
                OutlinedButton(onClick = { plan.onChangeFocus?.invoke() }, modifier = Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.focustest_change_focus))
                }
            }
        }
        test.offers.firstOrNull()?.let { offer ->
            if (focusRow != null) ListDivider()
            SheetRow(
                R.drawable.ic_timer,
                stringResource(R.string.focustest_full),
                trailing = { Text(stringResource(R.string.placementtest_about, formatMinutes(offer.minutes.toInt(), currentLocale()))) },
            ) {
                MutedText(stringResource(R.string.focustest_full_line))
                OutlinedButton(
                    busy = pressed == Pressed.Other,
                    onClick = onContinueTest,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = pressed != Pressed.Main,
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.placementtest_start)) }
            }
        }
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
