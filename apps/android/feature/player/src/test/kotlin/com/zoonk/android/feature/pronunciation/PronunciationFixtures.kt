package com.zoonk.android.feature.pronunciation

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationReviewSentence
import com.zoonk.api.models.PronunciationReviews
import com.zoonk.api.models.PronunciationRoundResult
import com.zoonk.api.models.PronunciationSentencePiece
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID

internal const val GOAL_ID = "00000000-0000-4000-8000-000000000047"

internal val RECORDING = VoiceRecording(byteArrayOf(1), 800, micStartupMs = 900)

/** A review of [word] said inside [text], split around each time [word] appears, as the API sends it. */
internal fun sentence(
    number: Int,
    word: String,
    text: String = word,
    respelling: String? = null,
    tip: String? = null,
    romanization: String? = null,
): ReviewSentence =
    PronunciationReviewSentence(
        audioUrl = null,
        id = UUID.fromString("00000000-0000-4000-8000-00000000000$number"),
        pieces =
            text
                .split(word)
                .flatMapIndexed {
                    index,
                    rest,
                    ->
                    listOfNotNull(PronunciationSentencePiece(true, word).takeIf { index > 0 }, PronunciationSentencePiece(false, rest))
                }.filter { it.text.isNotEmpty() },
        respelling = respelling,
        romanization = romanization,
        tip = tip,
        word = word,
    )

internal fun reviews(
    vararg sentences: ReviewSentence,
    language: String = "es",
) = PronunciationReviews(UUID.fromString(GOAL_ID), language, sentences.toList())

/**
 * [of]'s grade as the API sends it: each time its word appears said right when [isCorrect], otherwise heard as [heard], or
 * not heard without it.
 */
internal fun grade(
    isCorrect: Boolean,
    heard: String? = null,
    of: ReviewSentence = sentence(1, "a"),
): PronunciationAnswerGrade {
    val status =
        if (isCorrect) {
            "correct"
        } else if (heard != null) {
            "different"
        } else {
            "missed"
        }
    val pieces =
        of.pieces.map { piece ->
            buildJsonObject {
                put("text", piece.text)
                put("status", if (piece.focus) status else null)
                put("heard", if (piece.focus && !isCorrect) heard else null)
            }
        }
    return ApiJson.decodeFromString(
        PronunciationAnswerGrade.serializer(),
        """{"attemptId":"00000000-0000-4000-8000-000000000099","isCorrect":$isCorrect,"pieces":${JsonArray(pieces)}}""",
    )
}

internal val RESULT: PronunciationRoundResult =
    ApiJson.decodeFromString(
        PronunciationRoundResult.serializer(),
        """
        {"ceremony":null,"certificates":[],"reached":{"energy":80,"level":{"color":"yellow","level":3}},"brainPower":2,"correct":1,"total":1,
         "missionMoment":{"completed":["pronunciation"],"fullMeal":{"bonus":50,"paid":false},"missions":[
          {"kind":"review","status":"done","done":1,"total":1},
          {"kind":"pronunciation","status":"done","done":1,"total":1},
          {"kind":"somethingNew","status":"todo","done":0,"total":2,"minutes":12}]}}
        """.trimIndent(),
    )

/** Answers with [grades] in order; a null one is a recording without words. */
internal class FakePronunciationApi(
    var sentences: PronunciationReviews = reviews(),
    vararg grades: PronunciationAnswerGrade?,
) : PronunciationApi {
    private val grades = grades.toMutableList()
    var reviewsFail = false
    var result = RESULT

    override suspend fun reviews(
        session: AuthenticatedSession,
        goalId: String,
    ): PronunciationReviews {
        if (reviewsFail) throw ApiException(ApiError.Network)
        return sentences
    }

    override suspend fun answer(
        session: AuthenticatedSession,
        reviewId: String,
        goalId: String,
        roundId: String,
        recording: VoiceRecording,
        timeZone: String,
    ): PronunciationAnswerGrade = grades.removeAt(0) ?: throw ApiException(ApiError.Unavailable, "NO_SPEECH", 422)

    override suspend fun finish(
        session: AuthenticatedSession,
        roundId: String,
        goalId: String,
        timeZone: String,
    ): PronunciationRoundResult = result
}
