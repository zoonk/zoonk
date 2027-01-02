package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionImage
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.PracticeQuestion
import com.zoonk.schools.api.models.ShownQuestion
import com.zoonk.schools.api.models.TestQuestion
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** A school's question as the shared question pieces draw it. */
fun PracticeQuestion.asQuestion(): Question = readQuestion(ApiJson.encodeToJsonElement(this).jsonObject)

/** An answer in a student's own words is typed like any other. */
fun TestQuestion.asQuestion(): Question {
    val sent = ApiJson.encodeToJsonElement(this).jsonObject
    val isWritten = format == TestQuestion.Format.ESSAY || format == TestQuestion.Format.SPOKEN
    return readQuestion(if (isWritten) JsonObject(sent + ("format" to JsonPrimitive("typed"))) else sent)
}

/** Throws where a question is about a picture this build can't draw, which nobody could answer. */
private fun readQuestion(sent: JsonObject): Question {
    val cited = sent["citation"]?.jsonPrimitive?.contentOrNull
    val names = mapOf("itemId" to sent.getValue("questionId"))
    val source = if (cited == null) emptyMap() else mapOf("citation" to JsonObject(mapOf("text" to JsonPrimitive(cited))))
    val question = ApiJson.decodeFromJsonElement<Question>(JsonObject(sent + names + source))
    if (question.visual == LessonVisual.Unknown || question.set?.visual == LessonVisual.Unknown) throw ApiException(ApiError.UpdateNeeded)
    return question
}

/** One of a test whose results are out, drawn and never answered. */
fun ShownQuestion.asQuestion(): Question {
    val sent = ApiJson.encodeToJsonElement(this).jsonObject
    val isWritten = format == ShownQuestion.Format.ESSAY || format == ShownQuestion.Format.SPOKEN
    return readQuestion(if (isWritten) JsonObject(sent + ("format" to JsonPrimitive("typed"))) else sent)
}

/** A practice's question as its teacher reads it before giving it: every answer, with the right one marked. */
@Serializable
data class QuestionWithAnswer(
    /** What a child who doesn't read yet hears. */
    val audioUrl: String?,
    val choices: List<Choice>,
    val language: String,
    val support: Support,
    val text: String,
) {
    @Serializable
    data class Choice(
        val isRight: Boolean,
        /** What a child who doesn't read yet touches. */
        val picture: QuestionImage?,
        /** Null for true and false, whose words are the app's. */
        val text: String?,
    )

    @Serializable
    data class Support(
        val context: String?,
        val image: QuestionImage?,
        val visual: LessonVisual?,
    )
}
