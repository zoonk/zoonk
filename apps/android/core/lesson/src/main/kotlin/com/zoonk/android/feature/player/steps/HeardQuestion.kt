package com.zoonk.android.feature.player.steps

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.player.model.CountedPlace
import com.zoonk.android.feature.player.model.OptionVoice
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepVoice
import com.zoonk.android.feature.questions.AskedByVoice
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionImage

/** What was right, once it was checked: [rightIndex] is null when nobody knows, and [reason] is of what was picked. */
data class HeardOutcome(
    val isCorrect: Boolean,
    val rightIndex: Int?,
    val reason: String,
)

/** What it shows, to have before it's asked if the signal goes. None of one that's read. */
val Question.heardPictures: List<String>
    get() = heard?.let { voice -> listOfNotNull(image?.url) + voice.answers.map { it.picture.url } }.orEmpty()

private fun QuestionImage.asStepImage() = StepImage(id = "", url = url, alt = alt, width = width, height = height)

/** Each answer goes by its place. */
private fun Question.asScreen(
    heard: AskedByVoice,
    outcome: HeardOutcome?,
) = HeardScreen(
    id = itemId,
    asked = question,
    words = heard.words,
    image = image?.asStepImage(),
    optionPictures = heard.answers.withIndex().associate { (index, answer) -> "$index" to answer.picture.asStepImage() },
    voice =
        StepVoice(
            audioUrl = heard.audioUrl,
            options =
                heard.answers.withIndex().associate { (index, answer) ->
                    "$index" to OptionVoice(answer.audioUrl, answer.reasonAudioUrl)
                },
            count = heard.count.map { CountedPlace(it.left, it.top, it.width, it.height, it.text, it.audioUrl) },
        ),
    answers =
        options.orEmpty().mapIndexed { index, name ->
            HeardAnswer("$index", name, outcome?.reason.orEmpty(), isCorrect = index == outcome?.rightIndex)
        },
)

/**
 * A question of a practice or a test in its lesson's own screen: a voice asks it and names what's touched, and says
 * why once there's an [outcome]. Until then nothing on it tells which answer is right.
 */
@Composable
fun HeardQuestion(
    question: Question,
    heard: AskedByVoice,
    speech: SpeechPlayer,
    picked: Int?,
    cantListen: Boolean,
    setCantListen: (Boolean) -> Unit,
    outcome: HeardOutcome? = null,
    locked: Boolean = false,
    onPick: (Int) -> Unit,
) {
    StepMenuOptions(
        listOf(
            StepMenuChoice(
                if (cantListen) R.drawable.ic_hearing else R.drawable.ic_hearing_disabled,
                stringResource(if (cantListen) R.string.player_can_listen_now else R.string.player_cant_listen_now),
            ) { setCantListen(!cantListen) },
        ),
    )
    HeardScreenView(
        remember(question, outcome) { question.asScreen(heard, outcome) },
        // Every line has its recording, so no voice of the phone has to know its language.
        audio = rememberSpokenAudio(speech, language = ""),
        cantListen = cantListen,
        pickedId = picked?.toString(),
        verdict = outcome?.let { HeardVerdict(it.isCorrect) },
        locked = locked,
    ) { onPick(it.toInt()) }
}
