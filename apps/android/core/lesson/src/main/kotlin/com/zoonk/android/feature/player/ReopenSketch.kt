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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.LocalSketchUpload
import com.zoonk.android.feature.activities.SketchCanvas
import com.zoonk.android.feature.activities.isDrawn
import com.zoonk.android.feature.activities.sketchPhotoModel
import com.zoonk.android.feature.audio.checkNote
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.PlayableLibraryStepActivityContentSketch
import com.zoonk.api.models.SketchReadings
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.util.UUID

private data class SketchPractice(
    val opened: Boolean = false,
    val answer: ActivityAnswer? = null,
    val attempt: UUID = UUID.randomUUID(),
    val hint: Int = 0,
    val retry: Boolean = false,
    val busy: Boolean = false,
    val failed: Boolean = false,
    val reading: SketchReadings? = null,
)

private class ReopenSketchModel(
    private val submit: suspend (ActivityAnswer, UUID, Boolean, Boolean) -> LessonStepCheckResult?,
) : ViewModel() {
    var practice by mutableStateOf(SketchPractice())
        private set
    private var request: Job? = null
    val visit =
        Visit(onEnd = {
            request?.cancel()
            practice = SketchPractice()
        })

    fun open() {
        practice = practice.copy(opened = true)
    }

    fun nextHint() {
        practice = practice.copy(hint = practice.hint + 1)
    }

    fun retry() {
        practice = SketchPractice(opened = true, hint = practice.hint, retry = true)
    }

    fun edit(answer: ActivityAnswer?) {
        if (!practice.busy) practice = practice.copy(answer = answer, attempt = UUID.randomUUID(), failed = false)
    }

    fun check() {
        val drawn = practice.answer ?: return
        if (practice.busy) return
        val started = visit.number
        practice = practice.copy(busy = true, failed = false)
        request =
            viewModelScope.launch {
                val response = submit(drawn, practice.attempt, practice.hint > 0, practice.retry)
                if (started != visit.number) return@launch
                val reading = (response?.readings as? ActivityReadings.SketchReadingsValue)?.value
                practice = practice.copy(reading = reading, failed = reading == null, busy = false)
            }
    }
}

@Composable
internal fun ReopenSketch(
    lesson: PlayableLesson,
    step: LessonStep,
    content: PlayableLibraryStepActivityContentSketch,
    runId: String,
    submit: suspend (ActivityAnswer, UUID, Boolean, Boolean) -> LessonStepCheckResult?,
    upload: suspend (com.zoonk.android.feature.onboarding.PickedFile) -> String?,
    close: () -> Unit,
    ask: @Composable () -> Unit,
    review: () -> Unit,
) {
    val model = viewModel(key = "reopen-sketch:${step.id}:$runId") { ReopenSketchModel(submit) }
    VisitOf(model.visit)
    val practice = model.practice
    val result = practice.reading != null
    val label =
        when {
            !practice.opened -> R.string.player_open_practice
            result -> R.string.player_action_continue
            else -> R.string.player_see_result
        }

    val feedback = sketchFeedback(content, practice.reading?.assessment)
    TaskScaffold(
        note =
            checkNote(
                checking = practice.busy,
                failed = practice.failed,
            ),
        barBand = feedback?.band(ask, review),
        barTone = feedback?.verdict?.tone,
        barArrives = true,
        onClose = close,
        title = {
            Text(lesson.title)
        },
        bottomBar = {
            TaskActionBar {
                LessonStepActions(review, !practice.busy, ask) { main ->
                    if (result) {
                        OutlinedButton(onClick = model::retry) { Text(stringResource(R.string.player_action_try_again)) }
                    } else if (!practice.opened) {
                        OutlinedButton(onClick = review) { Text(stringResource(R.string.player_review_lesson_action)) }
                    }
                    Button(
                        modifier = main,
                        onClick = {
                            when {
                                !practice.opened -> model.open()
                                result -> review()
                                else -> model.check()
                            }
                        },
                        busy = practice.busy,
                        enabled = !practice.opened || result || isDrawn(practice.answer),
                    ) { Text(stringResource(label)) }
                }
            }
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (!practice.opened) {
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
                CompositionLocalProvider(LocalSketchUpload provides sketchPhotoModel(step.id, runId, upload)) {
                    SketchCanvas(
                        step,
                        content.fields.reference.alt,
                        content.fields.construction.alt,
                        practice.answer,
                        practice.reading,
                        result = result,
                        locked = practice.busy,
                        edit = model::edit,
                    )
                }
                if (result) {
                    Text((content.check as ActivityCheck.ActivityCheckExploreValue).value.explanation)
                } else {
                    val hints = content.practice?.hints.orEmpty()
                    if (practice.hint > 0) Text(hints[practice.hint - 1].text)
                    if (practice.hint <
                        hints.size
                    ) {
                        TextButton(onClick = model::nextHint) { Text(stringResource(R.string.player_practice_hint)) }
                    }
                }
            }
        }
    }
}
