package com.zoonk.android.feature.player

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.HeardStatus
import com.zoonk.android.feature.audio.HeardWord
import com.zoonk.android.feature.audio.ListenButton
import com.zoonk.android.feature.audio.SoundsLike
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SpokenHeard
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.SpokenPracticeWord
import com.zoonk.api.models.SpokenWordResult

/** The app's one speech player, for the lesson's listen buttons; none in previews and tests. */
val LocalLessonSpeech = staticCompositionLocalOf<SpeechPlayer?> { null }

/**
 * A spoken screen's take as it was heard, under the screen once its verdict shows, in a lesson and in a notebook replay alike;
 * nothing once the learner said they said it right, since the take no longer counts.
 */
@Composable
fun HeardWords(
    state: LessonPlayerState,
    step: LessonStep,
    take: VoiceRecording? = null,
) {
    val heard =
        state.results[step.id]
            ?.takeUnless { it.disputed }
            ?.heard
            ?.takeIf { state.phase == LessonPhase.Feedback } ?: return
    val spoken = step.content as? StepContent.SpokenAnswer ?: return
    SpokenWords(heard, spoken.content.language, take?.takeUnless { state.reviewing })
}

/**
 * Main's `LessonSpokenWords`: each word as it was heard, and the words to practice, which say
 * themselves when picked, normally then slowly.
 */
@Composable
fun SpokenWords(
    heard: SpokenHeard,
    language: String,
    take: VoiceRecording? = null,
) {
    val practice = heard.wordsToPractice
    var selected by rememberSaveable(heard) { mutableIntStateOf(0) }
    val word = practice.getOrNull(selected)
    val speech = LocalLessonSpeech.current
    val audio = speech?.let { rememberSpokenAudio(it, language) }
    val slowAudio = speech?.let { rememberSpokenAudio(it, language) }

    val owner = remember { Any() }
    var failed by remember(take) { mutableStateOf<SpokenPracticeWord?>(null) }
    DisposableEffect(speech, take) {
        onDispose { speech?.stop(owner) }
    }

    fun replay(item: SpokenPracticeWord): ((() -> Unit) -> Unit)? {
        val clip = item.takeClip ?: return null
        if (speech == null || take == null || item == failed) return null
        val start = clip.startMs
        val end = clip.endMs
        if (start < 0 || end <= start || end > take.durationMs) return null
        return { next ->
            speech.playTake(owner, take, start, end) { played ->
                if (!played) failed = item
                next()
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.player_what_we_heard),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelLarge,
        )
        if (heard.words.isEmpty()) {
            Text(heard.transcript, style = MaterialTheme.typography.titleMedium.copy(localeList = LocaleList(language)))
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            heard.words.forEach { item ->
                val index =
                    practice.indexOfFirst {
                        item.status != SpokenWordResult.Status.CORRECT && it.text == item.text && it.status.name == item.status.name
                    }
                if (index == -1) {
                    HeardWord(
                        item.text,
                        item.status.heard(),
                        item.heard,
                        MaterialTheme.typography.titleMedium.copy(localeList = LocaleList(language)),
                    )
                } else {
                    PracticeWord(item, language, selected = index == selected) {
                        selected = index
                        val sound = listOf(practice[index].spoken())
                        val listen = {
                            audio?.speak(sound, onDone = { slowAudio?.speak(sound, SpeechPlayer.SLOW_RATE) })
                            Unit
                        }
                        replay(practice[index])?.invoke(listen) ?: listen()
                    }
                }
            }
        }
        if (word != null) {
            PracticePanel(word, language) {
                if (audio != null && slowAudio != null) {
                    replay(word)?.let { play ->
                        OutlinedButton(onClick = { play {} }) {
                            Icon(
                                painterResource(R.drawable.ic_graphic_eq),
                                contentDescription = null,
                                modifier = Modifier.size(buttonIconSize()),
                            )
                            Text(stringResource(R.string.player_your_answer), Modifier.padding(start = 8.dp))
                        }
                    }
                    ListenButton(audio, listOf(word.spoken()), stringResource(R.string.player_listen))
                    ListenButton(
                        slowAudio,
                        listOf(word.spoken()),
                        stringResource(R.string.player_slowly),
                        rate = SpeechPlayer.SLOW_RATE,
                        icon = R.drawable.ic_snail,
                    )
                }
            }
        }
    }
}

private fun SpokenPracticeWord.spoken() = SpokenText(text, recording = audioUrl)

private fun SpokenWordResult.Status.heard(): HeardStatus? =
    when (this) {
        SpokenWordResult.Status.CORRECT -> HeardStatus.Correct
        SpokenWordResult.Status.DIFFERENT -> HeardStatus.Different
        SpokenWordResult.Status.MISSED -> HeardStatus.Missed
        SpokenWordResult.Status.UNKNOWN_DEFAULT_OPEN_API -> null
    }

@Composable
private fun PracticeWord(
    word: SpokenWordResult,
    language: String,
    selected: Boolean,
    onSelect: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.sm)

    // The chip's layout box is the chip it draws, so a short word keeps the sentence's gap to its neighbors; a tap
    // anywhere in the 48dp target around it still picks it.
    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
        Surface(
            selected = selected,
            onClick = onSelect,
            color = if (selected) MaterialTheme.zoonk.destructive.copy(alpha = PICKED_FILL) else MaterialTheme.colorScheme.errorContainer,
            shape = shape,
            border = if (selected && LocalMoreContrast.current) BorderStroke(2.dp, MaterialTheme.colorScheme.error) else null,
        ) {
            HeardWord(
                word.text,
                word.status.heard(),
                word.heard,
                MaterialTheme.typography.titleMedium.copy(localeList = LocaleList(language)),
                Modifier.padding(horizontal = 4.dp, vertical = ROOM_FOR_WAVE),
            )
        }
    }
}

@Composable
private fun PracticePanel(
    word: SpokenPracticeWord,
    language: String,
    listen: @Composable () -> Unit,
) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val title = stringResource(R.string.player_how_to_say, word.text)

    Column(
        modifier =
            Modifier
                .semantics { paneTitle = title }
                .drawBehind {
                    val x = if (layoutDirection == LayoutDirection.Rtl) size.width else 0f
                    drawLine(line, Offset(x, 0f), Offset(x, size.height), strokeWidth = 2.dp.toPx())
                }.padding(start = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            SoundsLike(word.text, word.respelling, language, Modifier.padding(end = 8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { listen() }
        }
        word.tip?.let { RichText(text = it, style = MaterialTheme.typography.bodyMedium) }
    }
}

private val ROOM_FOR_WAVE = 3.dp

private const val PICKED_FILL = 0.2f
