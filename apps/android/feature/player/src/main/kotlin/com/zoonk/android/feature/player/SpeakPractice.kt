package com.zoonk.android.feature.player

import android.os.SystemClock
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.audio.SpeakCue
import com.zoonk.android.feature.audio.TakePlayback
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ActivityReadings.ActivityReadingsSpeakValue
import com.zoonk.api.models.ActivityReadingsSpeak
import com.zoonk.api.models.LessonStepCheckInput.PracticeAction
import com.zoonk.api.models.LessonStepCheckResult.PracticeStatus
import com.zoonk.api.models.PlayableLibraryStepActivityContentSpeak
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun SpeakPractice(
    lesson: PlayableLesson,
    state: LessonPlayerState,
    step: LessonStep,
    content: PlayableLibraryStepActivityContentSpeak,
    previous: VoiceRecording?,
    dispatch: (LessonAction) -> Unit,
    submit: suspend (PracticeAction, VoiceRecording?, Boolean) -> com.zoonk.api.models.LessonStepCheckResult?,
    close: () -> Unit,
    reopened: String?,
    backEnabled: Boolean,
    ask: @Composable () -> Unit,
    review: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val recorder = remember { VoiceRecorder(context, scope) }
    val microphone by recorder.state.collectAsStateWithLifecycle()
    val live = microphone is VoiceRecorder.Status.Recording
    val speech = LocalLessonSpeech.current
    var clip by remember { mutableStateOf<VoiceRecording?>(null) }
    var status by remember { mutableStateOf<PracticeStatus?>(null) }
    var saved by remember { mutableStateOf<ActivityReadingsSpeak?>(null) }
    var opened by remember { mutableStateOf(false) }
    var hint by remember { mutableIntStateOf(0) }
    var failed by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf<PracticeAction?>(PracticeAction.PREPARE) }
    val result = if (reopened != null) saved else (state.results[step.id]?.readings as? ActivityReadingsSpeakValue)?.value
    val returning = reopened != null && !opened
    val bridge = reopened == null && state.bridge
    val deferred = status == PracticeStatus.DEFERRED
    val busy = sending != null || microphone == VoiceRecorder.Status.Acquiring

    fun send(
        action: PracticeAction,
        take: VoiceRecording? = null,
    ) {
        failed = false
        sending = action
        scope.launch {
            val response = submit(action, take, hint > 0)
            failed = response == null
            status = response?.practiceStatus
            saved = (response?.readings as? ActivityReadingsSpeakValue)?.value
            sending = null
        }
    }
    LaunchedEffect(Unit) {
        if (result == null) send(PracticeAction.PREPARE) else sending = null
    }

    fun leave() {
        when {
            reopened != null -> review()
            state.original != null -> dispatch(LessonAction.GoBack)
            deferred -> dispatch(LessonAction.SkipSteps(listOf(step.id)))
            else -> send(PracticeAction.DEFER)
        }
    }
    val record =
        rememberRecordTap(recorder, onRefused = { leave() }, record = {
            status = PracticeStatus.READY
            recorder.start { take ->
                clip = take
                send(PracticeAction.RECORD, take)
            }
        })
    val label =
        when {
            returning && deferred -> R.string.player_close_return
            result != null || deferred -> R.string.player_action_continue
            failed -> R.string.player_action_try_again
            returning -> R.string.player_open_practice
            bridge -> R.string.player_start_this_lesson
            live -> R.string.audio_record_stop
            status == PracticeStatus.NO_SPEECH -> R.string.player_record_again_action
            else -> R.string.audio_record
        }

    val press: () -> Unit = {
        when {
            deferred -> leave()
            result != null -> if (reopened != null) review() else dispatch(LessonAction.Continue)
            failed -> if (clip == null) send(PracticeAction.PREPARE) else send(PracticeAction.RECORD, clip)
            returning -> opened = true
            bridge -> dispatch(LessonAction.Continue)
            live -> recorder.stop()
            else -> record()
        }
    }
    TaskScaffold(
        barArrives = !state.reviewing,
        onClose = close,
        title = { Text(lesson.title) },
        bottomBar = {
            TaskActionBar {
                LessonStepActions(
                    onBack = { if (reopened != null) review() else dispatch(LessonAction.GoBack) },
                    backEnabled = !busy && !live && (reopened != null || backEnabled),
                    ask = ask,
                ) { main ->
                    when {
                        returning && !deferred -> {
                            OutlinedButton(
                                onClick = review,
                            ) { Text(stringResource(R.string.player_review_lesson_action)) }
                        }

                        result != null && reopened == null -> {
                            OutlinedButton(onClick = {
                                dispatch(LessonAction.TryAgain)
                            }) { Text(stringResource(R.string.player_action_try_again)) }
                        }

                        !returning && !bridge && result == null && !live && !deferred && !busy -> {
                            OutlinedButton(onClick = { leave() }) {
                                Text(stringResource(R.string.player_not_now_action))
                            }
                        }
                    }
                    Button(onClick = press, modifier = main, busy = busy) { Text(stringResource(label)) }
                }
            }
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            val title =
                when {
                    returning -> stringResource(R.string.player_lesson_complete)
                    result != null -> stringResource(R.string.player_your_recording)
                    bridge -> content.practice?.bridge?.title ?: content.prompt
                    else -> content.prompt
                }
            if (bridge) Text(stringResource(R.string.player_in_practice))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (returning) Icon(painterResource(R.drawable.ic_check), contentDescription = null)
                Text(title, style = MaterialTheme.typography.headlineSmall)
            }
            if (returning) {
                ActivityCanvas {
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(painterResource(if (deferred) R.drawable.ic_mic_off else R.drawable.ic_mic), contentDescription = null)
                        Column {
                            Text(content.practice?.bridge?.title ?: content.prompt, style = MaterialTheme.typography.titleMedium)
                            if (deferred) Text(stringResource(R.string.player_recording_unavailable))
                        }
                    }
                }
                lesson.map?.ideas?.let { ideas -> LessonSummaryIdeas(ideas.map { it.text }) }
            } else {
                if (result == null) {
                    Text(
                        if (bridge) {
                            content.practice
                                ?.bridge
                                ?.text
                                .orEmpty()
                        } else {
                            content.fields.situation
                        },
                    )
                }
                ActivityCanvas {
                    Column(
                        Modifier.fillMaxWidth().heightIn(min = if (result == null) 240.dp else 0.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                    ) {
                        val take = clip ?: previous
                        if (take != null && (result != null || deferred) && speech != null) {
                            TakePlayback(speech, take)
                        }
                        when {
                            result != null -> {
                                Text(
                                    buildAnnotatedString {
                                        append(result.transcript)
                                        result.feedback?.quote?.let { quote ->
                                            val start = result.transcript.indexOf(quote)
                                            if (start >= 0) {
                                                addStyle(SpanStyle(textDecoration = TextDecoration.Underline), start, start + quote.length)
                                            }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    style = MaterialTheme.zoonkType.lessonText,
                                )
                            }

                            deferred -> {
                                Text(stringResource(R.string.player_feedback_unavailable))
                            }

                            microphone == VoiceRecorder.Status.Unavailable -> {
                                Text(stringResource(R.string.player_recording_unavailable))
                            }

                            sending == PracticeAction.RECORD -> {
                                CircularProgressIndicator()
                                Text(stringResource(R.string.player_transcribing))
                            }

                            status == PracticeStatus.NO_SPEECH -> {
                                HorizontalDivider(
                                    Modifier.width(160.dp),
                                    thickness = 2.dp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Text(stringResource(R.string.player_nothing_heard))
                            }

                            else -> {
                                RecordClock(recorder, microphone)
                            }
                        }
                    }
                }
                if (result != null) {
                    val feedback = result.feedback
                    if (feedback != null) {
                        Text(feedback.explanation, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodyLarge)
                    } else {
                        Text(stringResource(R.string.player_sample_recording))
                        Text(content.fields.sample)
                    }
                } else if (!live && !busy && !bridge && !deferred) {
                    val hints = content.practice?.hints.orEmpty()
                    hints.getOrNull(hint - 1)?.let { Text(it.text) }
                    if (hint < hints.size) {
                        TextButton(
                            onClick = { hint++ },
                            leadingIcon = { ButtonIcon(R.drawable.ic_lightbulb) },
                            size = ButtonSize.Small,
                            edge = ButtonEdge.Start,
                        ) { Text(stringResource(R.string.player_practice_hint)) }
                    }
                }
            }
            if (failed) Text(stringResource(R.string.player_practice_error))
        }
    }
}

@Composable
private fun RecordClock(
    recorder: VoiceRecorder,
    status: VoiceRecorder.Status,
) {
    val start = (status as? VoiceRecorder.Status.Recording)?.startedAt
    var left by remember(start) { mutableStateOf(VoiceRecorder.MAX_DURATION_MS) }
    LaunchedEffect(start) {
        if (start != null) {
            while (left > 0) {
                left = (VoiceRecorder.MAX_DURATION_MS - (SystemClock.elapsedRealtime() - start)).coerceAtLeast(0)
                delay(200)
            }
        }
    }
    Box(Modifier.size(176.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(
            progress = { left.toFloat() / VoiceRecorder.MAX_DURATION_MS },
            modifier = Modifier.size(176.dp),
            color = if (start == null) MaterialTheme.colorScheme.outline else MaterialTheme.zoonk.vizAccent,
        )
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            if (start != null) SpeakCue(recorder, checking = false, modifier = Modifier.padding(horizontal = 24.dp), prompt = null)
            Text(formatClock(left), style = MaterialTheme.typography.headlineMedium)
        }
    }
}
