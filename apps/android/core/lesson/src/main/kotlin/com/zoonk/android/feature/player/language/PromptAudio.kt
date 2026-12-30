package com.zoonk.android.feature.player.language

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenAudio
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.audio.withoutFailure
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.isReadStep
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.isRecordingAnswer
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TakeTaskBarKey
import com.zoonk.android.ui.components.TaskBarKey

/**
 * A language screen's own recording (a letter, a word, a sentence to hear), which plays as its screen
 * opens, as on main; a recording that won't play is never voiced in its place.
 */
@Stable
class PromptAudio internal constructor(
    private val audio: SpokenAudio,
    private val autoplayed: MutableState<String?>,
    private val slowed: MutableState<Boolean>,
    private val onToggle: () -> Unit,
) {
    val state: SpeechState get() = audio.state

    val slow: Boolean get() = slowed.value

    fun toggle(url: String) = toggle(url, slowly = false)

    fun toggleSlow(url: String) = toggle(url, slowly = true)

    private fun toggle(
        url: String,
        slowly: Boolean,
    ) {
        onToggle()
        val busy = audio.isBusy
        if (busy) audio.cancel()
        if (!busy || slow != slowly) {
            slowed.value = slowly
            play(url, if (slowly) SpeechPlayer.SLOW_RATE else 1f)
        }
    }

    private fun play(
        url: String,
        rate: Float = 1f,
    ) = audio.speak(listOf(SpokenText(null, recording = url)), rate)

    internal fun cancel() = audio.cancel()

    internal fun autoplay(
        stepId: String,
        url: String,
    ) {
        if (autoplayed.value == stepId) return
        autoplayed.value = stepId
        slowed.value = false
        play(url)
    }

    internal fun forget() {
        autoplayed.value = null
    }
}

@Composable
fun rememberPromptAudio(
    speech: SpeechPlayer,
    language: String,
    onToggle: () -> Unit,
): PromptAudio {
    val audio = rememberSpokenAudio(speech, language)
    val autoplayed = rememberSaveable { mutableStateOf<String?>(null) }
    val slowed = rememberSaveable { mutableStateOf(false) }
    return PromptAudio(audio, autoplayed, slowed, onToggle)
}

fun promptAudioUrl(
    language: StepContent.Language,
    cantListen: Boolean,
): String? {
    val exercise = language.exercise.toExercise() ?: return null
    return when (language.kind) {
        StepKind.Alphabet -> (exercise.content as? ExerciseContent.Alphabet)?.content?.audioUrl
        StepKind.Listening -> exercise.sentence?.let { listeningAudioUrl(it, cantListen) }
        StepKind.Vocabulary -> exercise.word?.audioUrl
        else -> null
    }
}

/** A listening sentence's recording, which stays quiet for a learner who can't listen today: they read the sentence instead. */
internal fun listeningAudioUrl(
    sentence: ExerciseSentence,
    cantListen: Boolean,
): String? = sentence.audioUrl?.takeUnless { cantListen }

/**
 * The previous screen's sound stops, including when the lesson ends; this one's starts once per
 * visit, so going back plays it again while rotating or resizing doesn't. A spoken screen's listening exercise, shown when the
 * learner can't talk, plays each time they switch to it and stops when they switch back, as on main, and an answered one plays
 * only when it was answered by ear; a learner who can't listen today hears neither, and the sound plays again once they can. A
 * line to say plays before it's said; once it's judged, only when the learner asks.
 */
@Composable
fun PromptAudioEffect(
    step: LessonStep?,
    state: LessonPlayerState?,
    cantTalk: Boolean,
    cantListen: Boolean,
    prompt: PromptAudio,
) {
    val line = if (step == null || state == null) null else lineAudioUrl(step, state, cantTalk, cantListen)
    val url = if (step == null || state == null) null else shownPromptUrl(step, state, cantTalk, cantListen) ?: line
    val said = line != null && state?.results?.get(step?.id) != null
    LaunchedEffect(step?.id, url) {
        prompt.cancel()
        val id = step?.id ?: return@LaunchedEffect
        if (url == null) {
            prompt.forget()
        } else if (!said) {
            prompt.autoplay(id, url)
        }
    }
}

/** The line asked aloud, as the learner hears it: from memory it stays silent until it's shown, by them or by the verdict. */
internal fun lineAudioUrl(
    step: LessonStep,
    state: LessonPlayerState,
    cantTalk: Boolean,
    cantListen: Boolean,
): String? {
    val spoken = state.shownStep(step, cantTalk, cantListen).content as? StepContent.SpokenAnswer ?: return null
    val covered = spoken.fromMemory != null && state.results[step.id] == null && step.id !in state.helped
    return if (covered) {
        null
    } else {
        spoken.listening
            ?.toExercise()
            ?.sentence
            ?.audioUrl
    }
}

/** A line to say with its sound after it, which waits while the microphone is on ([recording]), or it would be in the take. */
@Composable
internal fun LineSound(
    url: String,
    prompt: PromptAudio,
    recording: Boolean,
) {
    LaunchedEffect(recording) { if (recording) prompt.cancel() }
    PromptAudioInlineButton(url, prompt, enabled = !recording)
}

internal fun shownPromptUrl(
    step: LessonStep,
    state: LessonPlayerState,
    cantTalk: Boolean,
    cantListen: Boolean,
): String? = (state.shownStep(step, cantTalk, cantListen).content as? StepContent.Language)?.let { promptAudioUrl(it, cantListen) }

/**
 * The bar's sound, between back and the main action, which P plays and pauses too, as on main: the word or letter a reading
 * screen shows, the line to say, or the sentence a listening screen asks about, which stays quiet once the learner can't listen.
 * Listening says on its screen when its sentence didn't play and offers to play it again.
 */
@Composable
fun PromptAudioBarButton(
    step: LessonStep,
    lesson: LessonPlayerState,
    actions: StepActions,
    prompt: PromptAudio,
) {
    val url =
        shownPromptUrl(step, lesson, actions.cantTalk, actions.cantListen)
            ?: lineAudioUrl(step, lesson, actions.cantTalk, actions.cantListen)
            ?: return
    val recording = isRecordingAnswer(step, actions)
    val state = if (step.isReadStep) prompt.state else prompt.state.withoutFailure()
    val label = pronunciationLabel(state)
    val toggle = { prompt.toggle(url) }
    TakeTaskBarKey(TaskBarKey.Sound, toggle.takeUnless { recording })
    OutlinedIconButton(onClick = toggle, modifier = Modifier.semantics { contentDescription = label }, enabled = !recording) {
        SpeechStatusIcon(state) { PlayIcon() }
    }
}

/**
 * A question asked by ear, at its top (main's `PromptAudioControls`): the sound again, large, and the same sound slowed
 * down. The bar's own button holds the sound key, so these answer a press only.
 */
@Composable
internal fun PromptAudioControls(
    url: String,
    prompt: PromptAudio,
) {
    val playing = prompt.state == SpeechState.Playing || prompt.state == SpeechState.Loading
    val normalLabel =
        if (playing &&
            !prompt.slow
        ) {
            stringResource(R.string.audio_stop)
        } else {
            stringResource(R.string.player_language_play_again)
        }
    val slowLabel =
        if (playing &&
            prompt.slow
        ) {
            stringResource(R.string.audio_stop)
        } else {
            stringResource(R.string.player_language_play_slowly)
        }

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedIconButton(
            onClick = { prompt.toggle(url) },
            modifier = Modifier.size(PLAY_SIZE).semantics { contentDescription = normalLabel },
            shape = CircleShape,
        ) {
            val icon =
                when {
                    playing && !prompt.slow -> R.drawable.ic_pause
                    prompt.state is SpeechState.Failed -> R.drawable.ic_error
                    else -> R.drawable.ic_volume_up
                }
            Icon(
                painterResource(icon),
                contentDescription = null,
                modifier = Modifier.size(24.dp),
            )
        }
        OutlinedIconButton(
            onClick = { prompt.toggleSlow(url) },
            modifier = Modifier.size(PLAY_SIZE).semantics { contentDescription = slowLabel },
            shape = CircleShape,
        ) {
            Icon(
                painterResource(if (playing && prompt.slow) R.drawable.ic_pause else R.drawable.ic_snail),
                contentDescription = null,
                modifier = Modifier.size(24.dp),
            )
        }
    }
}

private val PLAY_SIZE = 56.dp

/**
 * A word or a letter read aloud (main's `PromptAudioInline`): a quieter copy of the action bar's button at the word, where
 * learners look first, and the same sound slowed down beside it. The bar's button stays for the thumb.
 */
@Composable
internal fun PromptAudioInlineButton(
    url: String,
    prompt: PromptAudio,
    enabled: Boolean = true,
) {
    val normal = prompt.state.takeUnless { prompt.slow } ?: SpeechState.Idle
    val slow = prompt.state.takeIf { prompt.slow } ?: SpeechState.Idle
    val slowLabel = speechActionLabel(slow, stringResource(R.string.player_language_play_slowly))
    PronunciationButton(normal, enabled) { prompt.toggle(url) }
    IconButton(
        onClick = { prompt.toggleSlow(url) },
        modifier = Modifier.semantics { contentDescription = slowLabel },
        enabled = enabled,
        colors = IconButtonDefaults.iconButtonColors(contentColor = soundColor(slow)),
    ) {
        SpeechStatusIcon(slow) {
            Icon(painterResource(R.drawable.ic_snail), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
        }
    }
}

@Composable
internal fun PronunciationButton(
    state: SpeechState,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val label = pronunciationLabel(state)
    IconButton(
        onClick = onClick,
        modifier = Modifier.semantics { contentDescription = label },
        enabled = enabled,
        colors = IconButtonDefaults.iconButtonColors(contentColor = soundColor(state)),
    ) {
        SpeechStatusIcon(state) { PlayIcon() }
    }
}

@Composable
private fun soundColor(state: SpeechState) =
    if (state == SpeechState.Playing) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant

@Composable
private fun pronunciationLabel(state: SpeechState) = speechActionLabel(state, stringResource(R.string.player_language_play_pronunciation))

@Composable
private fun PlayIcon() =
    Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
