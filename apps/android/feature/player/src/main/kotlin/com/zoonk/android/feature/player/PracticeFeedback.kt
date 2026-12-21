package com.zoonk.android.feature.player

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictExplainRow
import com.zoonk.android.ui.components.VerdictExplainSheet
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.PlayableLibraryStepActivityContentSketch
import com.zoonk.api.models.SketchAssessment

internal class PracticeFeedback(
    right: Boolean,
    private val points: List<String>,
    private val prompt: String,
    private val check: ActivityCheck,
    private val sample: String? = null,
) {
    val verdict = if (right) Verdict.Correct else Verdict.Almost

    fun band(
        ask: @Composable () -> Unit,
        next: () -> Unit,
    ): @Composable () -> Unit =
        {
            var explaining by remember(prompt, points) { mutableStateOf(false) }
            VerdictBar(verdict.tone) {
                VerdictHeader(stringResource(verdict.label))
                points.forEach { VerdictReason(it, inExplain = true) }
                VerdictExplainRow(onClick = { explaining = true })
            }
            if (explaining) {
                VerdictExplainSheet(
                    onDismiss = { explaining = false },
                    actions = {
                        LessonStepActions({ explaining = false }, true, ask) { main ->
                            Button(onClick = {
                                explaining = false
                                next()
                            }, modifier = main) { Text(stringResource(R.string.player_action_continue)) }
                        }
                    },
                ) {
                    Text(prompt, style = MaterialTheme.typography.headlineSmall)
                    points.forEach { VerdictReason(it) }
                    if (sample != null) {
                        Text(stringResource(R.string.player_sample_recording), style = MaterialTheme.typography.labelLarge)
                        VerdictReason(sample)
                    }
                    (check as? ActivityCheck.ActivityCheckExploreValue)?.value?.explanation?.let { VerdictReason(it) }
                }
            }
        }
}

@Composable
internal fun sketchFeedback(
    content: PlayableLibraryStepActivityContentSketch,
    note: SketchAssessment?,
): PracticeFeedback? {
    if (note == null) return null
    val points =
        when (note.subject) {
            SketchAssessment.Subject.DRAWING -> {
                note.points
            }

            SketchAssessment.Subject.BLANK -> {
                listOf(stringResource(R.string.player_sketch_blank))
            }

            SketchAssessment.Subject.UNRELATED -> {
                listOf(stringResource(R.string.player_sketch_unrelated))
            }

            SketchAssessment.Subject.UNREADABLE, SketchAssessment.Subject.UNKNOWN_DEFAULT_OPEN_API -> {
                listOf(
                    stringResource(R.string.player_sketch_unreadable),
                )
            }
        }
    return PracticeFeedback(note.right, points, content.prompt, content.check)
}
