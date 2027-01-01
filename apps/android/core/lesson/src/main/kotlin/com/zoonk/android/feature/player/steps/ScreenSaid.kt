package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.ScreenWords
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.screenWords
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.ExerciseContent
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.language.listeningAudioUrl
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.ui.richtext.rememberMathWords
import com.zoonk.android.ui.richtext.spokenBlocks
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first

/** TalkBack drops words that come with the tap it's still telling about. */
private const val TAP_READ_MILLIS = 100L

/** Long enough for TalkBack to read the region, which then empties so nobody moving through the screen meets its words twice. */
private const val TAKEN_MILLIS = 1000L

/** Continue keeps TalkBack's focus, so it hears what each new screen says from [Region] (main's `ScreenSaid`). */
@Stable
class ScreenSaid internal constructor(
    /** False on the lesson's first screen, which is read as it opens, and on a practice opened again from its end. */
    val isSaid: Boolean,
    private val words: AnnotatedString,
) {
    /** Drawn over the screen: TalkBack never meets what another piece covers. */
    @Composable
    fun Region() {
        Box(
            Modifier.size(1.dp).semantics {
                // Over the screen they left, which may still be being read.
                liveRegion = LiveRegionMode.Assertive
                text = words
            },
        )
    }
}

@Composable
fun rememberScreenSaid(
    step: LessonStep?,
    state: LessonPlayerState?,
    actions: StepActions,
    language: LessonLanguage,
): ScreenSaid {
    val playing = state?.takeIf { it.run !is LessonRun.Refused && it.phase != LessonPhase.Completed }
    val screen = step?.takeIf { playing != null }?.let { "${playing?.position}:${it.id}:${playing?.bridge}" }
    val latestWords by rememberUpdatedState(
        if (playing == null || step == null) NOTHING else saidWords(step, playing, actions, language),
    )
    val isRecording by rememberUpdatedState(step != null && isRecordingAnswer(step, actions))
    val phase by rememberUpdatedState(playing?.phase)
    // Kept, so a screen drawn again by a fold or a rotation isn't said again.
    var heard by rememberSaveable { mutableStateOf<String?>(null) }
    var hasMoved by rememberSaveable { mutableStateOf(false) }
    var said by remember { mutableStateOf(NOTHING) }

    LaunchedEffect(screen) {
        said = NOTHING
        if (screen == null || screen == heard) return@LaunchedEffect
        hasMoved = heard != null
        heard = screen
        if (!hasMoved) return@LaunchedEffect
        val enteredIn = phase
        delay(TAP_READ_MILLIS)
        // The screen's own sound is heard first.
        language.speech?.playback?.first { it?.state != SpeechState.Loading && it?.state != SpeechState.Playing }
        // The microphone would hear it, and a verdict that came meanwhile matters more.
        if (isRecording || phase != enteredIn) return@LaunchedEffect
        said = latestWords
        delay(TAKEN_MILLIS)
        said = NOTHING
    }

    return ScreenSaid(isSaid = screen != null && (hasMoved || (heard != null && heard != screen)), words = said)
}

private val NOTHING = AnnotatedString("")

private val ENDS_IN_PUNCTUATION = Regex("""\p{P}$""")

@Composable
private fun saidWords(
    step: LessonStep,
    state: LessonPlayerState,
    actions: StepActions,
    language: LessonLanguage,
): AnnotatedString {
    val mathWords = rememberMathWords()
    val shown = state.shownStep(step, actions.cantTalk, actions.cantListen).content
    val parts =
        when (shown) {
            is StepContent.Language -> languageWords(shown, actions, language)
            is StepContent.Explanation -> explanationWords(shown) ?: state.screenWords(shown)
            is StepContent.Map -> listOf(app(R.string.player_lesson_map)) + state.screenWords(shown)
            is StepContent.Summary -> listOf(app(R.string.player_summary)) + state.screenWords(shown)
            else -> state.screenWords(shown)
        }

    return buildAnnotatedString {
        parts.forEach { part ->
            val spoken = spokenBlocks(part.text, mathWords)
            if (spoken.isEmpty()) return@forEach
            val line = if (part.runsOn || ENDS_IN_PUNCTUATION.containsMatchIn(spoken)) spoken else "$spoken."
            val locale = if (part.isApp) null else LocaleList(part.language ?: language.languages.learner)
            withStyle(SpanStyle(localeList = locale)) { append(line) }
            append(" ")
        }
    }
}

@Composable
private fun app(
    words: Int,
    vararg arguments: Any,
) = ScreenWords(stringResource(words, *arguments), isApp = true)

/** A tip's example is a line of its own in the language it teaches, as [GrammarTipSteps] draws it. */
@Composable
private fun explanationWords(explanation: StepContent.Explanation): List<ScreenWords>? {
    val tip = explanation.content.tip ?: return null
    val wrong = app(R.string.player_language_tip_wrong)
    val correct = app(R.string.player_language_tip_correct)
    val lines =
        tip.steps.flatMap { step ->
            val sentence = ScreenWords(step.parts.joinToString("") { it.text }, tip.language)
            val example = step.mistake?.let { listOf(wrong, ScreenWords(it, tip.language), correct, sentence) } ?: listOf(sentence)
            listOf(ScreenWords(step.text)) + example + listOfNotNull(step.translation?.let { ScreenWords(it) })
        }

    return listOfNotNull(explanation.content.title?.let { ScreenWords(it) }) + lines
}

@Composable
private fun languageWords(
    content: StepContent.Language,
    actions: StepActions,
    language: LessonLanguage,
): List<ScreenWords> {
    val exercise = remember(content.exercise) { content.exercise.toExercise() } ?: return emptyList()
    val languages = language.languages
    val learned = { text: String -> ScreenWords(text, languages.target) }
    val sentence = exercise.sentence
    val word = exercise.word

    return when (val asked = exercise.content) {
        is ExerciseContent.Alphabet -> {
            listOf(learned(asked.content.symbol), ScreenWords(asked.content.readingAid), ScreenWords(asked.content.pronunciation))
        }

        is ExerciseContent.FillBlank -> {
            val segments = asked.content.template.split("[BLANK]")
            listOfNotNull(asked.content.question?.let { ScreenWords(it) }) +
                segments.flatMapIndexed { index, segment ->
                    val gap = if (index == 0) null else app(R.string.player_language_blank, index).copy(runsOn = true)
                    listOfNotNull(gap, learned(segment).copy(runsOn = index < segments.lastIndex))
                }
        }

        is ExerciseContent.MatchColumns -> {
            listOf(asked.question?.let { ScreenWords(it) } ?: app(R.string.player_language_match_the_pairs))
        }

        is ExerciseContent.MultipleChoice -> {
            listOfNotNull(asked.content.context?.let(learned), asked.content.question?.let { ScreenWords(it) })
        }

        is ExerciseContent.Reply -> {
            listOfNotNull(
                ScreenWords(asked.content.partner),
                app(R.string.player_language_they_say),
                asked.content.thread
                    .lastOrNull()
                    ?.text
                    ?.let(learned),
                ScreenWords(asked.content.cue),
            )
        }

        ExerciseContent.Shared -> {
            when (content.kind) {
                StepKind.Listening -> {
                    val isHeard = sentence != null && (sentence.readsItself || listeningAudioUrl(sentence, actions.cantListen) != null)
                    if (isHeard) {
                        listOf(app(R.string.player_language_what_do_you_hear))
                    } else {
                        listOfNotNull(app(R.string.player_language_translate), sentence?.sentence?.let(learned))
                    }
                }

                StepKind.Translation -> {
                    val asks = if (languages.definesWords) R.string.player_language_which_means_this else R.string.player_language_translate
                    listOfNotNull(app(asks), word?.let { ScreenWords(it.translation) })
                }

                StepKind.Vocabulary -> {
                    listOfNotNull(word?.let { learned(it.word) }, word?.let { ScreenWords(it.translation) })
                }

                else -> {
                    listOfNotNull(app(R.string.player_language_translate), sentence?.let { ScreenWords(it.translation) })
                }
            }
        }
    }
}
