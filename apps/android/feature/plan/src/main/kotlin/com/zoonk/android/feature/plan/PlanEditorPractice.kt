package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanSteering
import com.zoonk.api.models.PlanSteeringMocks.Cadence
import com.zoonk.api.models.PlanSteeringPractice.Amount
import com.zoonk.api.models.WrittenPractice

internal val planActivities =
    PlanSteering.SkippedActivities.entries.filterNot {
        it ==
            PlanSteering.SkippedActivities.UNKNOWN_DEFAULT_OPEN_API
    }

@Composable
internal fun PlanActivities(
    page: PlanEditorState,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    if (page.kind != LearnerSummaryGoal.Kind.LANGUAGE) return
    val asked = edits.asked(PlanPart.Activities)
    val pending = edits.isPending(PlanPart.Activities)
    val skipped =
        page.plan.steering.skippedActivities
            .toSet()

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_what_you_practice))
        SelectionChips {
            planActivities.forEach { activity ->
                val isOn = activity !in skipped
                val selected = askedOn(asked, activity.value) ?: isOn
                SelectionChip(
                    text = activityName(activity),
                    selected = selected,
                    onClick = {
                        val activities = listOf(activity.value)
                        val operation = if (isOn) PlanOp.SkipActivities(activities) else PlanOp.RestoreActivities(activities)
                        edits.change(PlanPart.Activities, listOf(operation), null)
                    },
                    enabled = !pending,
                )
            }
        }
        if (edits.hasFailed(PlanPart.Activities)) SaveFailedText()
    }
}

@Composable
internal fun PlanPractice(
    page: PlanEditorState,
    edits: PlanEdits,
) {
    val practice = page.plan.steering.practice
    val asked = edits.asked(PlanPart.Practice).filterIsInstance<PlanOp.Practice>().firstOrNull()
    val amount = asked?.amount ?: practice.amount.value
    SelectRow(
        icon = LearnKind.Practice.icon,
        label = stringResource(R.string.plan_phase_practice),
        shown = studyLabel(amount),
        options = Amount.entries.filterNot { it == Amount.UNKNOWN_DEFAULT_OPEN_API },
        optionLabel = { studyLabel(it.value) },
        onPick = {
            if (it.value != amount || practice.until != null) {
                edits.change(PlanPart.Practice, listOf(PlanOp.Practice(it.value)), null)
            }
        },
        pending = edits.isPending(PlanPart.Practice),
    )
}

@Composable
internal fun PlanReview(
    page: PlanEditorState,
    edits: PlanEdits,
) {
    val review = page.plan.steering.review
    val asked = edits.asked(PlanPart.Review).filterIsInstance<PlanOp.Review>().firstOrNull()
    val off = asked?.off ?: review.off
    SelectRow(
        icon = LearnKind.Review.icon,
        label = stringResource(R.string.session_block_review),
        shown = reviewLabel(off),
        options = listOf(false, true),
        optionLabel = { reviewLabel(it) },
        onPick = {
            if (it != off || review.until != null) {
                edits.change(PlanPart.Review, listOf(PlanOp.Review(it, until = null)), null)
            }
        },
        pending = edits.isPending(PlanPart.Review),
    )
}

@Composable
private fun reviewLabel(off: Boolean) = stringResource(if (off) R.string.plan_off else R.string.plan_on)

@Composable
internal fun PlanMockCadence(
    page: PlanEditorState,
    edits: PlanEdits,
) {
    val mocks = page.plan.steering.mocks ?: return
    val asked = edits.asked(PlanPart.Mocks).filterIsInstance<PlanOp.MockCadence>().firstOrNull()
    val cadence = asked?.cadence ?: mocks.cadence.value
    SelectRow(
        icon = LearnKind.Mock.icon,
        label = stringResource(R.string.plan_mock_exams),
        shown = studyLabel(cadence),
        options = Cadence.entries.filterNot { it == Cadence.UNKNOWN_DEFAULT_OPEN_API },
        optionLabel = { studyLabel(it.value) },
        onPick = { if (it.value != cadence) edits.change(PlanPart.Mocks, listOf(PlanOp.MockCadence(it.value)), null) },
        pending = edits.isPending(PlanPart.Mocks),
    )
}

@Composable
private fun studyLabel(value: String) =
    stringResource(
        when (value) {
            "off" -> R.string.plan_off
            "less" -> R.string.plan_less
            "more" -> R.string.plan_practice_more
            "weekly" -> R.string.plan_weekly
            else -> R.string.plan_usual
        },
    )

@Composable
internal fun PlanWrittenPractice(
    page: PlanEditorState,
    edits: PlanEdits,
) {
    val practice = page.plan.writtenPractice ?: return
    val asked = edits.asked(PlanPart.Writing).filterIsInstance<PlanOp.WrittenCadence>().firstOrNull()

    WrittenCadenceChoice(
        practice = practice,
        asked = WrittenPractice.Cadence.entries.firstOrNull { it.value == asked?.cadence },
        pending = edits.isPending(PlanPart.Writing),
        failed = edits.hasFailed(PlanPart.Writing),
        onChange = { edits.change(PlanPart.Writing, listOf(PlanOp.WrittenCadence(it.value)), null) },
        inList = true,
    )
}

/**
 * Main's choice of when to practice the written tests, on the Plan and on a written test's page; [asked] shows while it
 * saves. [inList] is a row of a list that reaches the edges and says a failed save under it.
 */
@Composable
internal fun WrittenCadenceChoice(
    practice: WrittenPractice,
    asked: WrittenPractice.Cadence?,
    pending: Boolean,
    failed: Boolean,
    onChange: (WrittenPractice.Cadence) -> Unit,
    modifier: Modifier = Modifier,
    inList: Boolean = false,
) {
    val shown = asked ?: practice.cadence
    val cadences =
        WrittenPractice.Cadence.entries.filter {
            it != WrittenPractice.Cadence.UNKNOWN_DEFAULT_OPEN_API &&
                (it != WrittenPractice.Cadence.FINAL_WEEKS || practice.finalWeeksFrom != null)
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // The parts' names come from the notice, so none is set mid-sentence in a language's own casing.
        SelectRow(
            icon = R.drawable.ic_edit,
            label = stringResource(R.string.plan_when_to_practice_writing),
            shown = cadenceLabel(shown, practice),
            options = cadences,
            optionLabel = {
                if (it == WrittenPractice.Cadence.WEEKLY) {
                    val lessons = practice.lessonsBetween.weekly.toInt()
                    pluralStringResource(R.plurals.plan_cadence_lessons_recommended, lessons, lessons)
                } else {
                    cadenceLabel(it, practice)
                }
            },
            onPick = { if (it != shown) onChange(it) },
            modifier = if (inList) Modifier else Modifier.bleed(LIST_ITEM_INSET),
            pending = pending,
        )
        if (failed && !inList) SaveFailedText()
    }
}

@Composable
private fun cadenceLabel(
    cadence: WrittenPractice.Cadence,
    practice: WrittenPractice,
): String {
    val lessons =
        when (cadence) {
            WrittenPractice.Cadence.UNKNOWN_DEFAULT_OPEN_API -> return ""
            WrittenPractice.Cadence.FINAL_WEEKS -> return stringResource(R.string.plan_cadence_final_weeks)
            WrittenPractice.Cadence.WEEKLY -> practice.lessonsBetween.weekly.toInt()
            WrittenPractice.Cadence.BIWEEKLY -> practice.lessonsBetween.biweekly.toInt()
        }
    return pluralStringResource(R.plurals.plan_cadence_lessons, lessons, lessons)
}

/** Whether a change saving turns [activity] on or off; null while none asks about it. */
private fun askedOn(
    asked: List<PlanOp>,
    activity: String,
): Boolean? =
    asked.firstNotNullOfOrNull {
        when {
            it is PlanOp.SkipActivities && activity in it.activities -> false
            it is PlanOp.RestoreActivities && activity in it.activities -> true
            else -> null
        }
    }
