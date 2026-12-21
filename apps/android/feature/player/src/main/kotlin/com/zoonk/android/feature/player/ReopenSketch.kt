package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.SketchCanvas
import com.zoonk.android.feature.activities.Strokes
import com.zoonk.android.feature.activities.inkRemaining
import com.zoonk.android.feature.activities.sketchAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.PlayableLibraryStepActivityContentSketch
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
internal fun ReopenSketch(
    lesson: PlayableLesson,
    step: LessonStep,
    content: PlayableLibraryStepActivityContentSketch,
    submit: suspend (LessonStepAnswerActivityAnswer, UUID, Boolean, Boolean) -> LessonStepCheckResult?,
    prepare: suspend (Boolean) -> Boolean,
    upload: suspend (com.zoonk.android.feature.onboarding.PickedFile) -> String?,
    close: () -> Unit,
    ask: @Composable () -> Unit,
    review: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var opened by remember { mutableStateOf(false) }
    var drawing by remember { mutableStateOf<Strokes>(emptyList()) }
    var result by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var hint by remember { mutableIntStateOf(0) }
    var photo by remember { mutableStateOf<LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue?>(null) }
    var assessment by remember { mutableStateOf<com.zoonk.api.models.SketchAssessment?>(null) }
    var retry by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(UUID.randomUUID()) }

    val label =
        when {
            !opened -> R.string.player_open_practice
            result -> R.string.player_action_continue
            else -> R.string.player_see_result
        }

    fun press() {
        when {
            !opened -> {
                opened = true
            }

            result -> {
                review()
            }

            !busy -> {
                busy = true
                scope.launch {
                    val response = submit(photo ?: sketchAnswer(drawing), attempt, hint > 0, retry)
                    if (response?.practiceStatus == LessonStepCheckResult.PracticeStatus.DEFERRED) {
                        review()
                        return@launch
                    }
                    val stored = (response?.readings as? ActivityReadings.SketchReadingsValue)?.value
                    if (stored != null) {
                        assessment = stored.assessment
                        drawing = stored.strokes
                        result = true
                    }
                    failed = stored == null
                    busy = false
                }
            }
        }
    }
    val feedback = sketchFeedback(content, assessment)
    TaskScaffold(barBand = feedback?.band(ask, review), barTone = feedback?.verdict?.tone, barArrives = true, onClose = close, title = {
        Text(lesson.title)
    }, bottomBar = {
        TaskActionBar {
            LessonStepActions(review, !busy, ask) { main ->
                if (result) {
                    OutlinedButton(onClick = {
                        retry = true
                        result = false
                        drawing = emptyList()
                        photo = null
                        assessment = null
                        attempt = UUID.randomUUID()
                    }) { Text(stringResource(R.string.player_action_try_again)) }
                } else {
                    if (opened) {
                        SketchPhotoButton(step.id, photo, !busy, { if (prepare(retry)) review() }, upload) {
                            photo = it
                            drawing = emptyList()
                        }
                    }
                    OutlinedButton(enabled = !busy, onClick = review) {
                        Text(stringResource(if (opened) R.string.player_not_now_action else R.string.player_review_lesson_action))
                    }
                }
                Button(
                    modifier = main,
                    onClick = { press() },
                    busy = busy,
                    enabled = !opened || result || photo != null || inkRemaining(drawing) == 0.0,
                ) { Text(stringResource(label)) }
            }
        }
    }) { padding ->
        Column(
            Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (!opened) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(painterResource(R.drawable.ic_check), contentDescription = null)
                    Text(stringResource(R.string.player_lesson_complete), style = MaterialTheme.typography.headlineSmall)
                }
                ActivityCanvas {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Icon(painterResource(R.drawable.ic_pencil_line), contentDescription = null)
                        Text(content.practice?.bridge?.title ?: content.prompt, style = MaterialTheme.typography.titleMedium)
                    }
                }
                lesson.map?.ideas?.let { ideas -> LessonSummaryIdeas(ideas.map { it.text }) }
            } else {
                Text(if (result) content.fields.comparison else content.prompt, style = MaterialTheme.typography.headlineSmall)
                SketchCanvas(
                    step,
                    content.fields.reference.alt,
                    content.fields.construction.alt,
                    false,
                    result,
                    drawing,
                    busy,
                    photo?.value?.pathname,
                    assessment,
                ) { drawing = it }
                if (result) {
                    Text((content.check as ActivityCheck.ActivityCheckExploreValue).value.explanation)
                } else {
                    val hints = content.practice?.hints.orEmpty()
                    if (hint > 0) Text(hints[hint - 1].text)
                    if (hint < hints.size) TextButton(onClick = { hint++ }) { Text(stringResource(R.string.player_practice_hint)) }
                    if (failed) Text(stringResource(R.string.player_practice_error))
                }
            }
        }
    }
}
