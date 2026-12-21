package com.zoonk.android.feature.activities

import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.ActivityNamedValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswerAssignment
import com.zoonk.api.models.LessonStepAnswerActivityAnswerChoice
import com.zoonk.api.models.LessonStepAnswerActivityAnswerGrid
import com.zoonk.api.models.LessonStepAnswerActivityAnswerInputs
import com.zoonk.api.models.LessonStepAnswerActivityAnswerLinks
import com.zoonk.api.models.LessonStepAnswerActivityAnswerLinksLinksInner
import com.zoonk.api.models.LessonStepAnswerActivityAnswerNumeric
import com.zoonk.api.models.LessonStepAnswerActivityAnswerOrder
import com.zoonk.api.models.LessonStepAnswerActivityAnswerSelection
import com.zoonk.api.models.LessonStepAnswerActivityAnswerTimeline
import com.zoonk.api.models.LessonStepAnswerActivityAnswerTimelinePlacementsInner
import com.zoonk.api.models.TimelineTarget
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerAssignmentValue as AssignmentAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerChoiceValue as ChoiceAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerGridValue as GridAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerInputsValue as InputsValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerLinksValue as LinksAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerNumericValue as NumericAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerOrderValue as OrderAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerSelectionValue as SelectionAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTimelineValue as TimelineAnswerValue

fun choiceAnswer(optionId: String): ActivityAnswer =
    ChoiceAnswerValue(LessonStepAnswerActivityAnswerChoice(LessonStepAnswerActivityAnswerChoice.Kind.CHOICE, optionId))

val ActivityAnswer?.choiceId: String? get() = (this as? ChoiceAnswerValue)?.value?.optionId

fun numericAnswer(
    value: Double,
    previous: ActivityAnswer? = null,
): ActivityAnswer =
    NumericAnswerValue(
        LessonStepAnswerActivityAnswerNumeric(
            LessonStepAnswerActivityAnswerNumeric.Kind.NUMERIC,
            value,
            operations = (previous as? NumericAnswerValue)?.value?.operations,
        ),
    )

val ActivityAnswer?.numericValue: Double? get() = (this as? NumericAnswerValue)?.value?.`value`

fun timelineAnswer(placements: List<Pair<String, Long>>): ActivityAnswer =
    TimelineAnswerValue(
        LessonStepAnswerActivityAnswerTimeline(
            LessonStepAnswerActivityAnswerTimeline.Kind.TIMELINE,
            placements.map { (id, year) -> LessonStepAnswerActivityAnswerTimelinePlacementsInner(id, year) },
        ),
    )

val ActivityAnswer?.timelinePlacements: List<Pair<String, Long>>?
    get() = (this as? TimelineAnswerValue)?.value?.placements?.map { it.id to it.year }

fun timelineHits(
    answer: ActivityAnswer?,
    targets: List<TimelineTarget>,
): Set<String>? {
    val guesses = answer.timelinePlacements?.toMap() ?: return null
    return targets.filter { target -> guesses[target.id]?.let { it != 0L && it in target.min..target.max } == true }.map { it.id }.toSet()
}

fun orderAnswer(ids: List<String>): ActivityAnswer =
    OrderAnswerValue(LessonStepAnswerActivityAnswerOrder(ids, LessonStepAnswerActivityAnswerOrder.Kind.ORDER))

val ActivityAnswer?.orderIds: List<String>? get() = (this as? OrderAnswerValue)?.value?.ids

fun selectionAnswer(ids: List<String>): ActivityAnswer =
    SelectionAnswerValue(LessonStepAnswerActivityAnswerSelection(ids, LessonStepAnswerActivityAnswerSelection.Kind.SELECTION))

val ActivityAnswer?.selectionIds: List<String>? get() = (this as? SelectionAnswerValue)?.value?.ids

fun gridAnswer(cells: List<String>): ActivityAnswer =
    GridAnswerValue(LessonStepAnswerActivityAnswerGrid(cells, LessonStepAnswerActivityAnswerGrid.Kind.GRID))

val ActivityAnswer?.gridCells: List<String>? get() = (this as? GridAnswerValue)?.value?.cells

fun assignmentAnswer(pairs: Map<String, String>): ActivityAnswer =
    AssignmentAnswerValue(LessonStepAnswerActivityAnswerAssignment(LessonStepAnswerActivityAnswerAssignment.Kind.ASSIGNMENT, pairs))

val ActivityExpected?.numericValue: Double? get() = (this as? ActivityExpected.ActivityExpectedNumericValue)?.value?.`value`

val ActivityExpected?.interaction: ActivityExpectedAnswer? get() =
    (this as? ActivityExpected.ActivityExpectedInteractionValue)
        ?.value
        ?.answer

val ActivityExpected?.orderIds: List<String>? get() = (interaction as? ActivityExpectedAnswer.ActivityExpectedOrderValue)?.value?.ids

val ActivityExpected?.selectionIds: List<String>? get() =
    (interaction as? ActivityExpectedAnswer.ActivityExpectedSelectionValue)
        ?.value
        ?.ids

val ActivityExpected?.gridCells: List<String>? get() = (interaction as? ActivityExpectedAnswer.ActivityExpectedGridValue)?.value?.cells

val ActivityAnswer?.assignmentPairs: Map<String, String>? get() = (this as? AssignmentAnswerValue)?.value?.pairs

val ActivityExpected?.assignmentReasons: Map<String, String>? get() =
    (this as? ActivityExpected.ActivityExpectedInteractionValue)?.value?.reasons

val ActivityExpected?.assignmentPairs: Map<String, String>? get() =
    (interaction as? ActivityExpectedAnswer.ActivityExpectedAssignmentValue)
        ?.value
        ?.pairs

fun linksAnswer(links: List<Pair<String, String>>): ActivityAnswer =
    LinksAnswerValue(
        LessonStepAnswerActivityAnswerLinks(
            LessonStepAnswerActivityAnswerLinks.Kind.LINKS,
            links.map { (from, to) -> LessonStepAnswerActivityAnswerLinksLinksInner(from, to) },
        ),
    )

val ActivityAnswer?.links: List<Pair<String, String>>? get() = (this as? LinksAnswerValue)?.value?.links?.map { it.from to it.to }

val ActivityFrame.usesControls: Boolean get() =
    practice != null && check is ActivityCheck.ActivityCheckNumericValue && renderer?.practice?.numeric != null

fun controlAnswer(values: Map<String, Double>): ActivityAnswer =
    InputsValue(
        LessonStepAnswerActivityAnswerInputs(
            values.map {
                ActivityNamedValue(it.key, it.value)
            },
            LessonStepAnswerActivityAnswerInputs.Kind.INPUTS,
        ),
    )

val ActivityAnswer?.controls: Map<String, Double>? get() =
    (this as? InputsValue)?.value?.inputs?.let { list ->
        list.associate { it.name to it.value }.takeIf { it.size == list.size }
    }
