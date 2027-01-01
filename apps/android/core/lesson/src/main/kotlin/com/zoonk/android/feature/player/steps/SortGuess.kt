package com.zoonk.android.feature.player.steps

import androidx.compose.runtime.Composable
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.ActivityExpected.ActivityExpectedInteractionValue
import com.zoonk.api.models.ActivityExpectedAnswer.ActivityExpectedAssignmentValue
import com.zoonk.api.models.ActivityExpectedAssignment
import com.zoonk.api.models.ActivityExpectedInteraction
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** Cases to put into groups, with nothing of a practice around them. */
val LessonStep.isSort: Boolean
    get() =
        (content as? StepContent.Activity)?.let { it.content is CategorizeContent && it.frame.practice == null && it.drawn == null } ==
            true

/** Core's grade of cases put into groups, which each case's own group settles on the device. */
fun LessonStep.gradeSort(answer: ActivityAnswer): StepResult? {
    val activity = content as? StepContent.Activity ?: return null
    val items = (activity.content as? CategorizeContent)?.value?.fields?.items ?: return null
    val placed = answer.assignmentPairs ?: return null
    val pairs = items.associate { it.id to it.groupId }
    return StepResult(
        isCorrect = pairs.all { (id, group) -> placed[id] == group },
        feedback = (activity.frame.check as? InteractionCheckValue)?.value?.explanation,
        expected =
            ActivityExpectedInteractionValue(
                ActivityExpectedInteraction(
                    ActivityExpectedAssignmentValue(ActivityExpectedAssignment(ActivityExpectedAssignment.Kind.ASSIGNMENT, pairs)),
                    ActivityExpectedInteraction.Kind.INTERACTION,
                ),
            ),
    )
}

/** Every case in the group it goes in. */
val LessonStep.rightSort: ActivityAnswer?
    get() =
        ((content as? StepContent.Activity)?.content as? CategorizeContent)
            ?.value
            ?.fields
            ?.items
            ?.associate { it.id to it.groupId }
            ?.let(::assignmentAnswer)

/** The board of a sort where nobody has an account: it's checked here alone, and nothing saves, counts or repeats it. */
@Composable
fun SortBoard(
    step: LessonStep,
    answer: ActivityAnswer?,
    result: StepResult?,
    onAnswer: (ActivityAnswer?) -> Unit,
    takeNumberKeys: (((Int) -> Boolean)?) -> Unit,
) {
    val content = step.content as? StepContent.Activity ?: return
    val renderer = content.frame.renderer ?: return
    renderer.canvas(
        ActivityProps(
            content = content.content,
            answer = answer,
            expected = result?.expected,
            isCorrect = result?.isCorrect,
            phase = if (result == null) ActivityPhase.Answering else ActivityPhase.Checked,
            isLocked = result != null,
            onAnswerChange = onAnswer,
            takeNumberKeys = takeNumberKeys,
            step = step,
            stepId = step.id,
        ),
    )
}
