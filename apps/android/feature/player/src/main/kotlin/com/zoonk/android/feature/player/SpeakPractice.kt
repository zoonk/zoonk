package com.zoonk.android.feature.player

import android.content.Context
import android.os.SystemClock
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.PracticeHintRow
import com.zoonk.android.feature.activities.ToolVerdict
import com.zoonk.android.feature.activities.code.HintOffer
import com.zoonk.android.feature.activities.markedWords
import com.zoonk.android.feature.activities.writingResult
import com.zoonk.android.feature.audio.LevelTrack
import com.zoonk.android.feature.audio.TakePlayback
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.steps.ContextText
import com.zoonk.android.feature.player.steps.QuestionText
import com.zoonk.android.feature.player.steps.StepMenuItem
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ActivityReadings.ActivityReadingsSpeakValue
import com.zoonk.api.models.ActivityReadingsShortWritingFeedback
import com.zoonk.api.models.ActivityReadingsSpeak
import com.zoonk.api.models.LessonStepCheckInput.PracticeAction
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LessonStepCheckResult.PracticeStatus
import com.zoonk.api.models.PlayableLibraryStepActivityContentSpeak
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A speaking practice's take and what became of it, held through a rotation with its microphone. Leaving the screen ends the
 * visit: an unfinished take is thrown away, and coming back starts over.
 */
internal class SpeakPracticeModel(
    context: Context,
    private val submit: suspend (PracticeAction, VoiceRecording?, Boolean) -> LessonStepCheckResult?,
) : ViewModel() {
    val recorder = VoiceRecorder(context.applicationContext, viewModelScope)

    var clip by mutableStateOf<VoiceRecording?>(null)
        private set

    var status by mutableStateOf<PracticeStatus?>(null)
        private set

    var saved by mutableStateOf<ActivityReadingsSpeak?>(null)
        private set

    var opened by mutableStateOf(false)
        private set

    var hint by mutableIntStateOf(0)
        private set

    var failed by mutableStateOf(false)
        private set

    var sending by mutableStateOf<PracticeAction?>(PracticeAction.PREPARE)
        private set

    private var request: Job? = null
    private var prepared = false

    val visit = Visit(onEnd = ::clear)

    /** Once a visit: the practice is asked for, unless it's [answered]. */
    fun prepare(answered: Boolean) {
        if (prepared) return
        prepared = true
        if (answered) sending = null else send(PracticeAction.PREPARE)
    }

    fun send(action: PracticeAction) {
        val take = clip.takeIf { action == PracticeAction.RECORD }
        failed = false
        sending = action
        request =
            viewModelScope.launch {
                val response = submit(action, take, hint > 0)
                failed = response == null
                status = response?.practiceStatus
                saved = (response?.readings as? ActivityReadingsSpeakValue)?.value
                sending = null
            }
    }

    fun record() {
        status = PracticeStatus.READY
        // A take finishes closing after Stop, so one that lands once the learner left is dropped.
        val started = visit.number
        recorder.start { take ->
            if (visit.number != started) return@start
            clip = take
            send(PracticeAction.RECORD)
        }
    }

    fun retry() = send(if (clip == null) PracticeAction.PREPARE else PracticeAction.RECORD)

    fun open() {
        opened = true
    }

    fun nextHint() {
        hint++
    }

    /** They stopped before saying anything: the first hint shows by itself. */
    fun offerHint() {
        if (hint == 0) hint = 1
    }

    private fun clear() {
        recorder.cancel()
        request?.cancel()
        clip = null
        status = null
        saved = null
        opened = false
        hint = 0
        failed = false
        sending = PracticeAction.PREPARE
        prepared = false
    }

    override fun onCleared() = recorder.cancel()
}

/** The practice's take on [stepId]: as first asked, from a finished lesson ([reopened]) or tried again ([retried]). */
@Composable
internal fun speakPracticeModel(
    stepId: String,
    reopened: String?,
    retried: Boolean,
    submit: suspend (PracticeAction, VoiceRecording?, Boolean) -> LessonStepCheckResult?,
): SpeakPracticeModel {
    val context = LocalContext.current
    return viewModel(key = "speak:$stepId:$reopened:$retried") { SpeakPracticeModel(context, submit) }
}

@Composable
internal fun SpeakPractice(
    lesson: PlayableLesson,
    state: LessonPlayerState,
    step: LessonStep,
    content: PlayableLibraryStepActivityContentSpeak,
    previous: VoiceRecording?,
    dispatch: (LessonAction) -> Unit,
    model: SpeakPracticeModel,
    close: () -> Unit,
    reopened: String?,
    backEnabled: Boolean,
    ask: @Composable () -> Unit,
    progress: (@Composable () -> Unit)? = null,
    menu: @Composable RowScope.(StepMenuItem?) -> Unit = {},
    review: () -> Unit,
) {
    VisitOf(model.visit)
    val recorder = model.recorder
    val microphone by recorder.state.collectAsStateWithLifecycle()
    val live = microphone is VoiceRecorder.Status.Recording
    val status = model.status
    val failed = model.failed
    val sending = model.sending
    val result = if (reopened != null) model.saved else (state.results[step.id]?.readings as? ActivityReadingsSpeakValue)?.value
    val returning = reopened != null && !model.opened
    val deferred = status == PracticeStatus.DEFERRED
    val busy = sending != null || microphone == VoiceRecorder.Status.Acquiring
    val canDefer = !busy && result == null && !live && !returning && !deferred

    LaunchedEffect(model) { model.prepare(answered = result != null) }
    LaunchedEffect(model, canDefer) {
        if (!canDefer) return@LaunchedEffect
        delay(HintOffer.WAIT)
        model.offerHint()
    }

    fun leave() {
        when {
            reopened != null -> review()
            state.original != null -> dispatch(LessonAction.GoBack)
            deferred -> dispatch(LessonAction.SkipSteps(listOf(step.id)))
            else -> model.send(PracticeAction.DEFER)
        }
    }
    val record = rememberRecordTap(recorder, onRefused = { leave() }, record = model::record)
    val label =
        when {
            returning && deferred -> R.string.player_close_return
            result != null || deferred -> R.string.player_action_continue
            failed -> R.string.player_action_try_again
            returning -> R.string.player_open_practice
            live -> R.string.audio_record_stop
            status == PracticeStatus.NO_SPEECH -> R.string.player_record_again_action
            else -> R.string.audio_record
        }

    val press: () -> Unit = {
        when {
            deferred -> leave()
            result != null -> if (reopened != null) review() else dispatch(LessonAction.Continue)
            failed -> model.retry()
            returning -> model.open()
            live -> recorder.stop()
            else -> record()
        }
    }
    val said =
        result?.takeUnless { returning }?.let { heard ->
            val feedback = heard.feedback
            val works = feedback?.kind == ActivityReadingsShortWritingFeedback.Kind.STRENGTH
            writingResult(feedback?.explanation, works, content.fields.sample)
        }
    val cantTalk = stringResource(R.string.player_cant_talk_now)
    TaskScaffold(
        barArrives = !state.reviewing,
        barBand = said?.let { { ToolVerdict(it) } },
        barTone = said?.tone,
        onClose = close,
        title = { LessonTitle(lesson.title) },
        actions = {
            // Off the way to the work, so it waits in the menu, as on every screen answered out loud.
            menu(
                if (canDefer) {
                    { shut ->
                        DropdownMenuItem(
                            text = { Text(cantTalk) },
                            leadingIcon = { Icon(painterResource(R.drawable.ic_mic_off), contentDescription = null) },
                            onClick = {
                                shut()
                                leave()
                            },
                        )
                    }
                } else {
                    null
                },
            )
        },
        bottomBar = {
            TaskActionBar {
                LessonStepActions(
                    onBack = { if (reopened != null) review() else dispatch(LessonAction.GoBack) },
                    backEnabled = !busy && !live && (reopened != null || backEnabled),
                    ask = ask,
                ) { main ->
                    if (returning && !deferred) {
                        OutlinedButton(onClick = review) { Text(stringResource(R.string.player_review_lesson_action)) }
                    } else if (result != null && reopened == null) {
                        OutlinedButton(onClick = { dispatch(LessonAction.TryAgain) }) {
                            Text(stringResource(R.string.player_action_try_again))
                        }
                    }
                    Button(onClick = press, modifier = main, busy = busy) { Text(stringResource(label)) }
                }
            }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            progress?.invoke()
            StepColumn(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(vertical = 16.dp)) {
                when {
                    returning -> {
                        OpenPractice(lesson, content, deferred)
                    }

                    result != null -> {
                        SaidWords(model.clip ?: previous, result)
                    }

                    else -> {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            ContextText(content.fields.situation)
                            QuestionText(content.prompt)
                        }
                        RecordingPane(recorder, microphone, model, previous, press = { if (!busy) press() })
                        val hints = content.practice?.hints.orEmpty()
                        if (canDefer && (model.hint > 0 || status == PracticeStatus.NO_SPEECH)) HintLadder(model, hints.map { it.text })
                    }
                }
                if (failed) Text(stringResource(R.string.player_practice_error))
            }
        }
    }
}

/** The practice a finished lesson comes back to: what it was, and what the lesson taught. */
@Composable
private fun OpenPractice(
    lesson: PlayableLesson,
    content: PlayableLibraryStepActivityContentSpeak,
    deferred: Boolean,
) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(painterResource(R.drawable.ic_check), contentDescription = null)
        QuestionText(stringResource(R.string.player_lesson_complete))
    }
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
}

@Composable
private fun SaidWords(
    take: VoiceRecording?,
    result: ActivityReadingsSpeak,
) {
    val speech = LocalLessonSpeech.current
    QuestionText(stringResource(R.string.player_your_recording))
    if (take != null && speech != null) TakePlayback(speech, take)
    val feedback = result.feedback
    if (result.transcript.isNotBlank()) {
        Text(
            markedWords(result.transcript, feedback?.quote, feedback?.kind == ActivityReadingsShortWritingFeedback.Kind.STRENGTH),
            style = MaterialTheme.zoonkType.lessonText,
        )
    }
}

/** One microphone to press, and then the learner's voice in its place. The bar's action does the same, and TalkBack uses that one. */
@Composable
private fun RecordingPane(
    recorder: VoiceRecorder,
    microphone: VoiceRecorder.Status,
    model: SpeakPracticeModel,
    previous: VoiceRecording?,
    press: () -> Unit,
) {
    val speech = LocalLessonSpeech.current
    val take = model.clip ?: previous
    val isSending = model.sending == PracticeAction.RECORD
    ActivityCanvas {
        Column(
            Modifier.fillMaxWidth().heightIn(min = STAGE),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        ) {
            when {
                model.status == PracticeStatus.DEFERRED -> {
                    if (take != null && speech != null) TakePlayback(speech, take)
                    Text(stringResource(R.string.player_feedback_unavailable), textAlign = TextAlign.Center)
                }

                microphone == VoiceRecorder.Status.Unavailable -> {
                    Text(stringResource(R.string.player_recording_unavailable), textAlign = TextAlign.Center)
                }

                microphone is VoiceRecorder.Status.Recording -> {
                    LiveVoice(recorder, microphone.startedAt)
                }

                else -> {
                    OutlinedIconButton(
                        onClick = press,
                        modifier = Modifier.size(MICROPHONE).clearAndSetSemantics {},
                        shape = CircleShape,
                    ) {
                        if (isSending) {
                            CircularProgressIndicator(Modifier.size(MICROPHONE_ICON))
                        } else {
                            Icon(painterResource(R.drawable.ic_mic), contentDescription = null, Modifier.size(MICROPHONE_ICON))
                        }
                    }
                }
            }
            val said =
                when {
                    isSending -> stringResource(R.string.player_transcribing)
                    model.status == PracticeStatus.NO_SPEECH && model.sending == null -> stringResource(R.string.player_nothing_heard)
                    else -> null
                }
            said?.let { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

/** The learner's voice as it comes in, inside the time left, which empties around it. */
@Composable
private fun LiveVoice(
    recorder: VoiceRecorder,
    startedAt: Long,
) {
    val levels by recorder.levels.collectAsStateWithLifecycle()
    val left by produceState(VoiceRecorder.MAX_DURATION_MS, startedAt) {
        while (value > 0) {
            value = (VoiceRecorder.MAX_DURATION_MS - (SystemClock.elapsedRealtime() - startedAt)).coerceAtLeast(0)
            delay(FRAME_MILLIS)
        }
    }
    val time = formatClock(left)
    Box(
        Modifier.size(MICROPHONE).semantics(mergeDescendants = true) { contentDescription = time },
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator(
            progress = { left.toFloat() / VoiceRecorder.MAX_DURATION_MS },
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.zoonk.vizAccent,
            strokeWidth = 6.dp,
            trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.1f),
            gapSize = 0.dp,
        )
        LevelTrack(MaterialTheme.colorScheme.onSurface, { levels }, Modifier.width(76.dp))
    }
}

@Composable
private fun HintLadder(
    model: SpeakPracticeModel,
    hints: List<String>,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (model.hint < hints.size) {
            TextButton(
                onClick = model::nextHint,
                leadingIcon = { ButtonIcon(R.drawable.ic_lightbulb) },
                size = ButtonSize.Small,
                edge = ButtonEdge.Start,
            ) { Text(stringResource(R.string.player_practice_hint)) }
        }
        hints.getOrNull(model.hint - 1)?.let { PracticeHintRow(it) }
    }
}

private val STAGE = 192.dp
private val MICROPHONE = 128.dp
private val MICROPHONE_ICON = 48.dp
private const val FRAME_MILLIS = 50L
