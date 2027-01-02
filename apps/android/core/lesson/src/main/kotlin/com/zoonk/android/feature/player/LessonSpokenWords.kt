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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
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
import com.zoonk.android.ui.components.AnswerDiffText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.diffAnswer
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.keepWordsWhole
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.SpokenPracticeWord

/** The app's one speech player, for the lesson's listen buttons; none in previews and tests. */
val LocalLessonSpeech = staticCompositionLocalOf<SpeechPlayer?> { null }

/**
 * A spoken screen's missed take as it was heard, under the screen once its verdict shows, in a lesson and in a notebook replay alike;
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
            ?.takeUnless { it.disputed || it.isCorrect }
            ?.heard
            ?.takeIf { state.phase == LessonPhase.Feedback } ?: return
    val spoken = step.content as? StepContent.SpokenAnswer ?: return
    SpokenWords(
        heard,
        spoken.content.language,
        line = spoken.content.targetText,
        needsSound = spoken.content.romanization != null,
        take = take?.takeUnless { state.reviewing },
    )
}

private fun String.hasOtherScript(): Boolean =
    codePoints().anyMatch { Character.isLetter(it) && Character.UnicodeScript.of(it) != Character.UnicodeScript.LATIN }

/** Regular, as the line itself is: only what went wrong is marked. */
@Composable
private fun heardStyle(language: String) =
    MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal, localeList = LocaleList(language))

/**
 * What we heard, with its sound under it where the line has its own. Nothing the learner can't read. A [missedLine] with all its
 * words has nothing marked in it, so what came beside them is marked here.
 */
@Composable
internal fun Transcript(
    heard: SpokenHeard,
    language: String,
    needsSound: Boolean,
    missedLine: String? = null,
) {
    val isUnread = needsSound && heard.transcript.hasOtherScript()
    if (heard.transcript.isBlank() || (isUnread && heard.transcriptRomanization == null)) return
    val changes =
        remember(heard, missedLine) {
            missedLine
                ?.takeIf { heard.saysTheLine }
                ?.let { diffAnswer(heard.transcript, it) }
        }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            stringResource(R.string.player_what_we_heard),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelLarge,
        )
        if (changes == null) {
            Text(
                keepWordsWhole(heard.transcript),
                style = heardStyle(language),
            )
        } else {
            AnswerDiffText(
                changes,
                Modifier.clearAndSetSemantics { contentDescription = heard.transcript },
                heardStyle(language),
            )
        }
        if (isUnread) {
            Text(
                heard.transcriptRomanization.orEmpty(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/**
 * Main's `LessonSpokenWords`: each word as it was heard, and the words to practice, which say
 * themselves when picked, normally then slowly.
 */
@Composable
fun SpokenWords(
    heard: SpokenHeard,
    language: String,
    line: String,
    /** Whether the learner still reads the line by its sound. */
    needsSound: Boolean,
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
        Transcript(heard, language, needsSound, missedLine = line)
        if (practice.size > 1 || (word != null && replay(word) != null)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                practice.forEachIndexed { index, item ->
                    PracticeWord(item, language, selected = index == selected) {
                        selected = index
                        speech?.stop(owner)
                        audio?.cancel()
                        slowAudio?.cancel()
                        val listen = {
                            item.spoken()?.let { segment ->
                                val sound = listOf(segment)
                                audio?.speak(sound, onDone = { slowAudio?.speak(sound, SpeechPlayer.SLOW_RATE) })
                            }
                            Unit
                        }
                        replay(item)?.invoke(listen) ?: listen()
                    }
                }
            }
        }
        if (word != null) {
            PracticePanel(word, language) {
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
                val segment = word.spoken()
                if (segment != null && audio != null && slowAudio != null) {
                    ListenButton(audio, listOf(segment), stringResource(R.string.player_listen))
                    ListenButton(
                        slowAudio,
                        listOf(segment),
                        stringResource(R.string.player_slowly),
                        rate = SpeechPlayer.SLOW_RATE,
                        icon = R.drawable.ic_snail,
                    )
                }
            }
        }
    }
}

private fun SpokenPracticeWord.spoken(): SpokenText? =
    if (respelling == null) {
        SpokenText(text, recording = audioUrl, romanization = romanization)
    } else {
        audioUrl?.let { SpokenText(text = null, recording = it) }
    }

@Composable
private fun PracticeWord(
    word: SpokenPracticeWord,
    language: String,
    selected: Boolean,
    onSelect: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.sm)

    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
        Surface(
            selected = selected,
            onClick = onSelect,
            color = if (selected) MaterialTheme.zoonk.destructive.copy(alpha = PICKED_FILL) else MaterialTheme.colorScheme.errorContainer,
            shape = shape,
            border = if (selected && LocalMoreContrast.current) BorderStroke(2.dp, MaterialTheme.colorScheme.error) else null,
        ) {
            Column(Modifier.padding(horizontal = 8.dp, vertical = 4.dp)) {
                Text(word.text, style = heardStyle(language))
                word.romanization?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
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
            SoundsLike(word.text, word.respelling, language, Modifier.padding(end = 8.dp), word.romanization)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { listen() }
        }
        word.tip?.let { RichText(text = it, style = MaterialTheme.typography.bodyMedium) }
    }
}

private const val PICKED_FILL = 0.2f
