package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.essay.WritingWalk
import com.zoonk.android.feature.essay.toGrade
import com.zoonk.android.feature.mock.runner.EssayGrading
import com.zoonk.android.feature.mock.runner.StepDetail
import com.zoonk.android.feature.mock.runner.StepHeader
import com.zoonk.android.feature.mock.runner.writtenPlace
import com.zoonk.android.feature.result.InnerSteps
import com.zoonk.android.feature.result.ResultStep
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.format.factsLine
import com.zoonk.api.models.MockEssay
import com.zoonk.api.models.MockExam
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/** One essay's step: its result once it's graded, read as a practice answer's is. */
internal data class EssayStep(
    val essay: MockEssay,
) {
    val id = "essay-${essay.itemId}"
}

internal fun essaySteps(view: MockExam): List<EssayStep> = view.essays.map(::EssayStep)

@Composable
internal fun EssayStep.resultStep(
    grading: EssayGrading,
    onGrade: () -> Unit,
    onAnswers: (() -> Unit)?,
): ResultStep {
    val grade = remember(essay.grade) { essay.grade?.toGrade() }
    val writing = essay.writing
    val place = writtenPlace(writing, essay.area)
    if (grade != null) {
        val steps = WritingWalk(grade, writing, essay.text.orEmpty(), essay.context, essay.question, onAnswers).steps()
        val feedback = steps.drop(1).takeIf { it.isNotEmpty() }?.let { InnerSteps(stringResource(R.string.mock_result_see_feedback), it) }
        return ResultStep(id, inner = feedback) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SectionHeader(factsLine(place, writing.title))
                if (essay.unsure) EssayUnsure()
            }
            steps.first().content()
        }
    }

    val waits = essay.status == MockEssay.Status.PENDING && grading != EssayGrading.Grading
    return ResultStep(
        id,
        skipLabel = if (waits) stringResource(R.string.essay_skip_rewrite) else null,
        action =
            if (waits) {
                { main -> Button(onClick = onGrade, modifier = main) { Text(stringResource(R.string.mock_result_grade_it)) } }
            } else {
                null
            },
    ) {
        StepHeader {
            Eyebrow(place, Modifier.padding(bottom = 6.dp))
            StepTitle(writing.title, Modifier.stepHeading())
            if (essay.status == MockEssay.Status.BLANK) StepDetail(stringResource(R.string.mock_result_left_blank))
            if (essay.unsure) EssayUnsure()
        }
        if (essay.status == MockEssay.Status.PENDING) PendingGrade(grading)
    }
}

/** Not sure, as the review's rows show it, on an essay the learner marked. */
@Composable
private fun EssayUnsure() {
    ProvideTextStyle(MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)) {
        UnsureFacts("", unsure = true)
    }
}

/** Grading is started by the hand-in; here it shows going, or why the bar offers to grade it again. */
@Composable
private fun PendingGrade(grading: EssayGrading) {
    if (grading == EssayGrading.Grading) {
        var slow by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) {
            delay(SLOW_GRADING)
            slow = true
        }
        Row(
            Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircularProgressIndicator(Modifier.size(18.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, strokeWidth = 2.dp)
            StepDetail(stringResource(if (slow) R.string.mock_result_grading_slow else R.string.mock_result_grading))
        }
        return
    }

    val failed = grading == EssayGrading.Failed
    StepDetail(
        stringResource(if (failed) R.string.mock_result_grading_failed else R.string.mock_result_not_graded),
        if (failed) Modifier.semantics { liveRegion = LiveRegionMode.Assertive } else Modifier,
    )
}

private val SLOW_GRADING = 30.seconds
