package com.zoonk.android.feature.player.steps

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpokenAudio
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.language.ListenMenuOption
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepVoice
import com.zoonk.android.ui.components.MissingPicture
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlinx.coroutines.delay

/** The sound of a verdict comes first, and what it means after it. */
private const val AFTER_VERDICT_MS = 550L

private const val TRY_AGAIN_MS = 4000L

private const val OPENING = "opening"
private const val EAR_ICON_SHARE = 0.45f

private val EAR_SIZE = 80.dp

/** A phone on its side has room for the smallest button a finger finds. */
private val EAR_SIDEWAYS = 48.dp
private val BADGE_SIZE = 32.dp
private val ALONE_HEIGHT = 420.dp
private val ASKED_HEIGHT = 240.dp

/** A phone on its side has no height for a picture over its answers. */
private val SIDEWAYS_HEIGHT = 340.dp

private enum class HeardResult { Right, Wrong }

/** [reason] is empty and [isCorrect] false until somebody checks an answer that comes without its key. */
@Immutable
internal data class HeardAnswer(
    val id: String,
    val name: String,
    val reason: String,
    val isCorrect: Boolean,
)

/** What a screen shows and says to a child who doesn't read yet, whoever asks it. */
@Immutable
internal data class HeardScreen(
    val id: String,
    val asked: String,
    val words: String?,
    val image: StepImage?,
    val optionPictures: Map<String, StepImage>,
    val voice: StepVoice?,
    val answers: List<HeardAnswer>,
)

/** [isFixing]: a first miss, whose right answer stays a secret. */
@Immutable
internal data class HeardVerdict(
    val isCorrect: Boolean,
    val isFixing: Boolean = false,
)

/**
 * A screen for a child who doesn't read yet (main's `HeardStepView`): one picture, a button to hear it again and the
 * answers to touch. It speaks as it opens, names what's touched and says why after the check. The words are always
 * there for TalkBack, and shown when nobody can listen.
 */
@Composable
internal fun HeardView(
    step: LessonStep,
    state: LessonPlayerState,
    locked: Boolean,
    actions: StepActions,
    language: LessonLanguage,
) {
    val check = (step.content as? StepContent.Check)?.content
    val explanation = (step.content as? StepContent.Explanation)?.content
    val verdict = state.results[step.id] ?: state.missedTry

    ListenMenuOption(actions)
    HeardScreenView(
        HeardScreen(
            id = step.id,
            asked = check?.question ?: explanation?.text.orEmpty(),
            words = check?.heard?.words ?: explanation?.heard?.words,
            image = step.image,
            optionPictures = step.optionPictures,
            voice = step.voice,
            answers = check?.options.orEmpty().map { HeardAnswer(it.id, it.text, it.reason, it.isCorrect) },
        ),
        audio = language.speech?.let { rememberSpokenAudio(it, language.languages.learner) },
        cantListen = actions.cantListen,
        pickedId = (state.answers[step.id] as? LessonAnswer.Check)?.optionId,
        verdict = verdict?.let { HeardVerdict(it.isCorrect, isFixing = state.missedTry != null && step.id !in state.results) },
        locked = locked,
        // One answered before is opened to be heard again, from its question.
        saysWhy = !state.reviewing,
        onEngage = actions::engage,
    ) { actions.select(LessonAnswer.Check(it)) }
}

/** The screen itself, in a lesson, a practice or a test. */
@Composable
internal fun HeardScreenView(
    screen: HeardScreen,
    audio: SpokenAudio?,
    cantListen: Boolean,
    pickedId: String?,
    verdict: HeardVerdict?,
    locked: Boolean,
    saysWhy: Boolean = true,
    onEngage: () -> Unit = {},
    onPick: (id: String) -> Unit,
) {
    val answers = screen.answers
    val voice = screen.voice
    val picked = answers.find { it.id == pickedId }?.takeIf { verdict != null }
    val reasonUrl = picked?.takeIf { saysWhy }?.let { voice?.options?.get(it.id)?.reasonAudioUrl }
    // What was said last, kept through a rotation so nothing is said twice.
    var said by rememberSaveable(screen.id) { mutableStateOf<String?>(null) }
    var counted by rememberSaveable(screen.id) { mutableStateOf(emptyList<Int>()) }
    var showsHand by rememberSaveable(screen.id) { mutableStateOf(true) }

    fun say(url: String?) {
        if (url != null && !cantListen) audio?.speak(listOf(SpokenText(null, recording = url)))
    }

    LaunchedEffect(screen.id, cantListen) {
        if (cantListen) {
            audio?.cancel()
        } else if (said == null) {
            said = OPENING
            say(voice?.audioUrl)
        }
    }
    LaunchedEffect(reasonUrl) {
        if (reasonUrl != null && said != reasonUrl) {
            delay(AFTER_VERDICT_MS)
            said = reasonUrl
            say(reasonUrl)
        }
    }

    val showsWords = cantListen || audio?.state is SpeechState.Failed || voice?.audioUrl == null
    // Read instead of heard, what a verdict means takes the question's place, as it does in the voice.
    val says = picked?.reason?.takeIf { showsWords } ?: screen.asked
    val height = LocalStepViewHeight.current
    val sideways = height != null && height < SIDEWAYS_HEIGHT

    val picture: @Composable (Modifier) -> Unit = { modifier ->
        screen.image?.let {
            Box(modifier.heightIn(max = if (answers.isEmpty()) ALONE_HEIGHT else ASKED_HEIGHT), Alignment.Center) {
                HeardPicture(it, if (answers.isEmpty()) PictureFrame.Hero else PictureFrame.Question, PictureShape.Landscape) {
                    CountedThings(voice?.count.orEmpty(), counted, showsHand, Modifier.matchParentSize()) { touched, number ->
                        onEngage()
                        counted = touched
                        showsHand = false
                        say(number.audioUrl)
                    }
                }
            }
        }
    }
    val rest: @Composable () -> Unit = {
        screen.words?.let {
            Text(it, style = MaterialTheme.typography.headlineLarge, textAlign = TextAlign.Center)
        }
        SaidWords(says, showsWords)
        if (!cantListen) {
            EarButton(
                if (sideways) EAR_SIDEWAYS else EAR_SIZE,
                playing =
                    audio?.state == SpeechState.Playing || audio?.state == SpeechState.Loading,
            ) {
                onEngage()
                counted = emptyList()
                say(reasonUrl ?: voice?.audioUrl)
            }
        }
        if (answers.isNotEmpty()) {
            HeardAnswers(screen, pickedId, verdict, locked, showsWords) { answer ->
                said = answer.id
                onPick(answer.id)
                say(voice?.options?.get(answer.id)?.audioUrl)
            }
        }
        SpokenVerdict(verdict?.isCorrect, picked?.reason)
    }

    if (sideways) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(24.dp), Alignment.CenterVertically) {
            picture(Modifier.weight(1f).heightIn(max = height))
            Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) { rest() }
        }
    } else {
        Column(
            Modifier.fillMaxWidth().then(if (height == null) Modifier else Modifier.heightIn(min = height)),
            Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
            Alignment.CenterHorizontally,
        ) {
            picture(Modifier.fillMaxWidth())
            rest()
        }
    }
}

/**
 * A child can't ask for a picture that didn't come, so it's asked for again by itself. Until it's here, an answer says
 * in its place what the voice calls it. [over] lies on exactly the picture.
 */
@Composable
private fun HeardPicture(
    image: StepImage,
    frame: PictureFrame,
    shape: PictureShape,
    modifier: Modifier = Modifier,
    alt: String? = image.alt,
    word: String? = null,
    over: @Composable BoxScope.() -> Unit = {},
) {
    var missing by remember(image.url) { mutableStateOf(false) }

    if (missing) {
        LaunchedEffect(Unit) {
            delay(TRY_AGAIN_MS)
            missing = false
        }
        MissingPicture(frame, modifier, shape) {
            word?.let {
                Text(
                    it,
                    Modifier.padding(8.dp).clearAndSetSemantics {},
                    style = MaterialTheme.typography.bodyLarge,
                    textAlign = TextAlign.Center,
                )
            }
        }
    } else {
        Box {
            PrivatePicture(image.url, alt, image.width, image.height, frame, modifier, shape, onFail = { missing = true })
            over()
        }
    }
}

/** What the voice says, for whoever reads the screen another way. */
@Composable
private fun SaidWords(
    words: String,
    shown: Boolean,
) {
    if (shown) {
        Text(
            words,
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.bodyLarge,
            textAlign = TextAlign.Center,
        )
    } else {
        Box(
            Modifier.size(1.dp).semantics {
                heading()
                contentDescription = words
            },
        )
    }
}

@Composable
private fun SpokenVerdict(
    right: Boolean?,
    reason: String?,
) {
    val said =
        right?.let {
            stringResource(
                if (it) R.string.player_verdict_correct else R.string.player_verdict_incorrect,
            ) + " " + reason.orEmpty()
        }
    Box(
        Modifier.size(1.dp).semantics {
            liveRegion = LiveRegionMode.Polite
            said?.let { contentDescription = it }
        },
    )
}

/** As large as a small hand needs, wherever there is room. */
@Composable
private fun EarButton(
    size: Dp,
    playing: Boolean,
    onClick: () -> Unit,
) {
    val label = stringResource(R.string.player_listen_again)
    Surface(
        onClick = onClick,
        modifier = Modifier.size(size).semantics { contentDescription = label },
        shape = CircleShape,
        color = if (playing) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.secondaryContainer,
        contentColor = if (playing) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSecondaryContainer,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null, modifier = Modifier.size(size * EAR_ICON_SHARE))
        }
    }
}

@Composable
private fun HeardAnswers(
    screen: HeardScreen,
    pickedId: String?,
    verdict: HeardVerdict?,
    locked: Boolean,
    showsNames: Boolean,
    onPick: (HeardAnswer) -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().padding(top = BADGE_SIZE / 2).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        screen.answers.forEach { answer ->
            val picked = answer.id == pickedId
            val result =
                when {
                    verdict == null -> null
                    answer.isCorrect && !verdict.isFixing -> HeardResult.Right
                    picked && !answer.isCorrect -> HeardResult.Wrong
                    else -> null
                }
            HeardAnswerCard(
                screen.optionPictures[answer.id],
                answer,
                picked,
                result,
                !locked,
                showsNames,
                Modifier.weight(1f),
            ) { onPick(answer) }
        }
    }
}

/** Nothing lies over its picture, whose every part may count: the pick is its edge, and the verdict sits on it. */
@Composable
private fun HeardAnswerCard(
    picture: StepImage?,
    answer: HeardAnswer,
    picked: Boolean,
    result: HeardResult?,
    enabled: Boolean,
    showsNames: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val colors = MaterialTheme.colorScheme
    val spoken =
        when (result) {
            HeardResult.Right -> stringResource(R.string.answer_tag_correct)
            HeardResult.Wrong -> stringResource(R.string.player_verdict_incorrect)
            null -> null
        }

    Box(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .clip(shape)
                .border(BorderStroke(if (picked) 3.dp else 1.dp, if (picked) colors.onSurface else colors.outlineVariant), shape)
                .selectable(picked, enabled = enabled, role = Role.RadioButton, onClick = onClick)
                .semantics {
                    if (!showsNames) contentDescription = answer.name
                    spoken?.let { stateDescription = it }
                }.padding(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            picture?.let {
                HeardPicture(
                    it,
                    PictureFrame.Question,
                    PictureShape.Square,
                    Modifier.fillMaxWidth(),
                    alt = null,
                    word = answer.name.takeUnless { showsNames },
                )
            }
            if (showsNames || picture == null) {
                Text(answer.name, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
            }
        }
        result?.let {
            Badge(
                if (it == HeardResult.Right) R.drawable.ic_check else R.drawable.ic_close,
                if (it == HeardResult.Right) colors.tertiary else colors.error,
                Modifier.align(Alignment.TopCenter).offset(y = -BADGE_SIZE / 2),
            )
        }
    }
}

@Composable
private fun Badge(
    @DrawableRes glyph: Int,
    color: Color,
    modifier: Modifier,
) {
    val edge = MaterialTheme.colorScheme.background
    Box(
        modifier
            .size(BADGE_SIZE)
            .clip(CircleShape)
            .background(edge)
            .padding(2.dp)
            .clip(CircleShape)
            .background(color),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(glyph), contentDescription = null, modifier = Modifier.size(20.dp), tint = edge)
    }
}
