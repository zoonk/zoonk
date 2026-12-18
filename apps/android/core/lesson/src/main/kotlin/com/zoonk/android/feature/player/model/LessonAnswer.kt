package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.api.ApiJson
import com.zoonk.api.encodeWithKnownEnums
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.LessonRunAnswerResult
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.LessonStepAnswerActivity
import com.zoonk.api.models.LessonStepAnswerChallenge
import com.zoonk.api.models.LessonStepAnswerCheck
import com.zoonk.api.models.LessonStepAnswerFillBlank
import com.zoonk.api.models.LessonStepAnswerListening
import com.zoonk.api.models.LessonStepAnswerMatchColumns
import com.zoonk.api.models.LessonStepAnswerMatchColumnsUserPairsInner
import com.zoonk.api.models.LessonStepAnswerMultipleChoice
import com.zoonk.api.models.LessonStepAnswerOutput
import com.zoonk.api.models.LessonStepAnswerReading
import com.zoonk.api.models.LessonStepAnswerReply
import com.zoonk.api.models.LessonStepAnswerSimulation
import com.zoonk.api.models.LessonStepAnswerSpokenAnswer
import com.zoonk.api.models.LessonStepAnswerTranslation
import com.zoonk.api.models.LessonStepAnswerTypedAnswer
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LessonStepCheckResultCorrectionsInner
import com.zoonk.api.models.LessonStepCheckResultKeyPointsInner
import com.zoonk.api.models.SituationChoice
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.SpokenPracticeWord
import com.zoonk.api.models.SpokenWordResult
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException

typealias AnswerCorrection = LessonStepCheckResultCorrectionsInner
typealias AnswerKeyPoint = LessonStepCheckResultKeyPointsInner

private const val MAX_MATCH_COLUMNS_MISTAKES = 50

/** A learner's answer to one screen. A hook's guess is never sent: it isn't graded. */
@Immutable
@Serializable
sealed interface LessonAnswer {
    @Serializable
    data class Simulation(
        val choices: List<Situation.Choice> = emptyList(),
        val optionId: String? = null,
        val rule: com.zoonk.android.feature.player.engine.SituationRule? = null,
        val skip: Boolean = false,
    ) : LessonAnswer

    @Serializable
    data class Hook(
        val optionId: String,
    ) : LessonAnswer

    @Serializable
    data class Check(
        val optionId: String,
    ) : LessonAnswer

    @Serializable
    data class Typed(
        val text: String,
    ) : LessonAnswer

    /** A spoken screen's sentence typed instead of said. */
    @Serializable
    data class Spoken(
        val text: String,
    ) : LessonAnswer

    @Serializable
    data class Activity(
        val answer: ActivityAnswer,
    ) : LessonAnswer

    /** The choice picked at each decision, in order. */
    @Serializable
    data class Challenge(
        val choiceIds: List<String>,
    ) : LessonAnswer

    @Serializable
    data class MultipleChoice(
        val optionId: String,
    ) : LessonAnswer

    @Serializable
    data class Translation(
        val optionId: String,
    ) : LessonAnswer

    @Serializable
    data class FillBlank(
        val userAnswers: List<String>,
    ) : LessonAnswer

    @Serializable
    data class Reading(
        val arrangedWords: List<String>,
    ) : LessonAnswer

    /** A conversation's reply, built from tiles as a reading's sentence is. */
    @Serializable
    data class Reply(
        val arrangedWords: List<String>,
    ) : LessonAnswer

    @Serializable
    data class Listening(
        val arrangedWords: List<String>,
    ) : LessonAnswer

    @Serializable
    data class MatchColumns(
        val pairs: List<Pair<String, String>>,
        val mistakes: Int,
    ) : LessonAnswer
}

/** Written words the learner can lose by leaving: typed answers and a spoken sentence typed instead. */
val LessonAnswer.writtenText: String?
    get() =
        when (this) {
            is LessonAnswer.Typed -> text
            is LessonAnswer.Spoken -> text
            else -> null
        }

fun LessonAnswer.toApi(): LessonStepAnswer? =
    when (this) {
        is LessonAnswer.Hook -> {
            null
        }

        is LessonAnswer.Check -> {
            LessonStepAnswer.LessonStepAnswerCheckValue(LessonStepAnswerCheck(LessonStepAnswerCheck.Kind.CHECK, optionId))
        }

        is LessonAnswer.Typed -> {
            LessonStepAnswer.LessonStepAnswerTypedAnswerValue(
                LessonStepAnswerTypedAnswer(LessonStepAnswerTypedAnswer.Kind.TYPED_ANSWER, text.trim()),
            )
        }

        is LessonAnswer.Spoken -> {
            LessonStepAnswer.LessonStepAnswerSpokenAnswerValue(
                LessonStepAnswerSpokenAnswer(LessonStepAnswerSpokenAnswer.Kind.SPOKEN_ANSWER, text.trim()),
            )
        }

        is LessonAnswer.Activity -> {
            LessonStepAnswer.LessonStepAnswerActivityValue(LessonStepAnswerActivity(answer, LessonStepAnswerActivity.Kind.ACTIVITY))
        }

        is LessonAnswer.Simulation -> {
            LessonStepAnswer.LessonStepAnswerSimulationValue(
                LessonStepAnswerSimulation(
                    kind = LessonStepAnswerSimulation.Kind.SIMULATION,
                    optionId = optionId,
                    choices =
                        choices
                            .takeIf {
                                it.isNotEmpty()
                            }?.map { SituationChoice(it.beat, it.inputs, it.move) },
                ),
            )
        }

        is LessonAnswer.Challenge -> {
            LessonStepAnswer.LessonStepAnswerChallengeValue(LessonStepAnswerChallenge(choiceIds, LessonStepAnswerChallenge.Kind.CHALLENGE))
        }

        is LessonAnswer.FillBlank -> {
            LessonStepAnswer.LessonStepAnswerFillBlankValue(
                LessonStepAnswerFillBlank(LessonStepAnswerFillBlank.Kind.FILL_BLANK, userAnswers),
            )
        }

        is LessonAnswer.Listening -> {
            LessonStepAnswer
                .LessonStepAnswerListeningValue(
                    LessonStepAnswerListening(arrangedWords, LessonStepAnswerListening.Kind.LISTENING),
                ).takeIf { arrangedWords.isNotEmpty() }
        }

        is LessonAnswer.MatchColumns -> {
            LessonStepAnswer.LessonStepAnswerMatchColumnsValue(
                LessonStepAnswerMatchColumns(
                    LessonStepAnswerMatchColumns.Kind.MATCH_COLUMNS,
                    mistakes.coerceAtMost(MAX_MATCH_COLUMNS_MISTAKES).toLong(),
                    pairs.map { (left, right) -> LessonStepAnswerMatchColumnsUserPairsInner(left, right) },
                ),
            )
        }

        is LessonAnswer.MultipleChoice -> {
            LessonStepAnswer.LessonStepAnswerMultipleChoiceValue(
                LessonStepAnswerMultipleChoice(LessonStepAnswerMultipleChoice.Kind.MULTIPLE_CHOICE, optionId),
            )
        }

        is LessonAnswer.Reading -> {
            LessonStepAnswer.LessonStepAnswerReadingValue(LessonStepAnswerReading(arrangedWords, LessonStepAnswerReading.Kind.READING))
        }

        is LessonAnswer.Reply -> {
            LessonStepAnswer.LessonStepAnswerReplyValue(LessonStepAnswerReply(arrangedWords, LessonStepAnswerReply.Kind.REPLY))
        }

        is LessonAnswer.Translation -> {
            LessonStepAnswer.LessonStepAnswerTranslationValue(
                LessonStepAnswerTranslation(LessonStepAnswerTranslation.Kind.TRANSLATION, optionId),
            )
        }
    }

/**
 * A saved answer as this build can show it, read through the answer it would send. Null for one of a kind or value newer than
 * the build (answered on the web or an updated app): its verdict still stands, so the screen shows as answered without the pick.
 */
fun LessonStepAnswerOutput.toLessonAnswer(): LessonAnswer? {
    val known = encodeWithKnownEnums(LessonStepAnswerOutput.serializer(), this) ?: return null
    return try {
        ApiJson.decodeFromJsonElement(LessonStepAnswer.serializer(), known).toLessonAnswer()
    } catch (_: SerializationException) {
        null
    }
}

fun LessonStepAnswer.toLessonAnswer(): LessonAnswer =
    when (this) {
        is LessonStepAnswer.LessonStepAnswerCheckValue -> {
            LessonAnswer.Check(value.optionId)
        }

        is LessonStepAnswer.LessonStepAnswerTypedAnswerValue -> {
            LessonAnswer.Typed(value.text)
        }

        is LessonStepAnswer.LessonStepAnswerSpokenAnswerValue -> {
            LessonAnswer.Spoken(value.text)
        }

        is LessonStepAnswer.LessonStepAnswerActivityValue -> {
            LessonAnswer.Activity(value.answer)
        }

        is LessonStepAnswer.LessonStepAnswerSimulationValue -> {
            LessonAnswer.Simulation(value.choices.orEmpty().map { Situation.Choice(it.beat, it.move, it.inputs) }, value.optionId)
        }

        is LessonStepAnswer.LessonStepAnswerChallengeValue -> {
            LessonAnswer.Challenge(value.choiceIds)
        }

        is LessonStepAnswer.LessonStepAnswerFillBlankValue -> {
            LessonAnswer.FillBlank(value.userAnswers)
        }

        is LessonStepAnswer.LessonStepAnswerListeningValue -> {
            LessonAnswer.Listening(value.arrangedWords)
        }

        is LessonStepAnswer.LessonStepAnswerMatchColumnsValue -> {
            LessonAnswer.MatchColumns(
                value.userPairs.map {
                    it.left to it.right
                },
                value.mistakes.toInt(),
            )
        }

        is LessonStepAnswer.LessonStepAnswerMultipleChoiceValue -> {
            LessonAnswer.MultipleChoice(value.selectedOptionId)
        }

        is LessonStepAnswer.LessonStepAnswerReadingValue -> {
            LessonAnswer.Reading(value.arrangedWords)
        }

        is LessonStepAnswer.LessonStepAnswerReplyValue -> {
            LessonAnswer.Reply(value.arrangedWords)
        }

        is LessonStepAnswer.LessonStepAnswerTranslationValue -> {
            LessonAnswer.Translation(value.selectedOptionId)
        }
    }

/** What a spoken answer was heard as, word by word, with up to two words to practice. */
@Immutable
data class SpokenHeard(
    val transcript: String,
    val words: List<SpokenWordResult>,
    val wordsToPractice: List<SpokenPracticeWord>,
)

/**
 * A screen's verdict. [checked] is false for a typed answer or a reply the server didn't grade (shown
 * with the sample answer and no marks, not as wrong); [attemptId] ties a verdict given on the device to the server's word
 * on it, which adds [savedMistake] later. [disputeId] is set on a wrong spoken take that hasn't counted
 * yet, which the learner can say they said right; once they did, it is [disputed] and counts neither way.
 */
@Immutable
data class StepResult(
    val isCorrect: Boolean,
    val checked: Boolean = true,
    val answerText: String? = null,
    val correctAnswer: String? = null,
    val feedback: String? = null,
    val corrections: List<AnswerCorrection> = emptyList(),
    val keyPoints: List<AnswerKeyPoint>? = null,
    val expected: ActivityExpected? = null,
    val savedMistake: Boolean = false,
    val score: Double? = null,
    val spelling: String? = null,
    val attemptId: String? = null,
    val heard: SpokenHeard? = null,
    val disputeId: String? = null,
    val disputed: Boolean = false,
) {
    companion object {
        const val BAR_ANSWER_LENGTH = 120
    }
}

fun LessonStepCheckResult.toStepResult(answerText: String?): StepResult =
    StepResult(
        isCorrect = isCorrect,
        checked = checked,
        answerText = answerText,
        correctAnswer = correctAnswer,
        feedback = feedback,
        corrections = corrections,
        keyPoints = keyPoints,
        expected = expected,
        savedMistake = savedMistake,
        score = score,
        spelling = spelling,
    )

/**
 * A saved answer's result; a recording, which has no answer to show, shows what was heard. A take the learner said they said
 * right comes back disputed: "Not counted".
 */
fun LessonRunAnswerResult.toStepResult(isRecording: Boolean): StepResult =
    LessonStepCheckResult(
        checked = checked,
        correctAnswer = correctAnswer,
        corrections = corrections,
        expected = expected,
        feedback = feedback,
        isCorrect = isCorrect,
        keyPoints = keyPoints,
        savedMistake = savedMistake,
        score = score,
        spelling = spelling,
    ).toStepResult(answerText)
        .copy(
            heard = answerText?.takeIf { isRecording }?.let { SpokenHeard(it, words = emptyList(), wordsToPractice = emptyList()) },
            disputed = disputed == true,
        )

/** Main's `fromSpokenGrade`: what was heard, and the sentence to say when it wasn't right. */
fun SpokenAnswerGrade.toStepResult(targetText: String): StepResult =
    StepResult(
        isCorrect = isCorrect,
        checked = checked != false,
        answerText = transcript,
        correctAnswer = targetText.takeUnless { isCorrect || checked == false },
        feedback = explanation,
        score = score,
        attemptId = attemptId.toString(),
        heard = SpokenHeard(transcript, words, wordsToPractice),
        disputeId = disputeId?.toString(),
    )
