package com.zoonk.android.feature.testout

import com.zoonk.android.data.recode
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StartTestOut200Response
import com.zoonk.api.models.TestOut
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Test

class TestOutDecodingTest {
    @Test
    fun aSittingWithItsQuestionsReadsFromItsStartAndItsRead() {
        val started = ApiJson.decodeFromString<StartTestOut200Response>(SITTING)
        val read = ApiJson.decodeFromString<TestOut>(SITTING)

        assertEquals(StartTestOut200Response.TestOutValue(read), started)
        assertEquals(
            listOf(QuestionFormat.MultipleChoice, QuestionFormat.TrueFalse, QuestionFormat.MatchPairs, QuestionFormat.Order),
            read.questions.map { it.recode<JsonElement, Question>().format },
        )
    }

    private companion object {
        val SITTING =
            """
            {"answered":0,"celebration":null,"chapterId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c001","chapterTitle":"Sound",
             "generationId":null,"id":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c002","lessonsAhead":4,"level":null,
             "questions":[
              {"context":null,"image":null,"itemId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c003",
               "skillId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c009","visual":null,"format":"multipleChoice",
               "options":["Pitch","Volume"],"question":"What does frequency set?","select":1,"set":null},
              {"context":null,"image":null,"itemId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c004",
               "skillId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c009","visual":null,"format":"trueFalse",
               "options":null,"question":"Sound travels in a vacuum.","set":null},
              {"context":null,"image":null,"itemId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c005",
               "skillId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c009","visual":null,"format":"matchPairs","key":null,
               "left":["Kazoo","Tuning fork"],"options":null,"question":"Match each to its sound.",
               "right":["Buzz","Pure tone"],"set":null},
              {"context":null,"image":null,"itemId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c006",
               "skillId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c009","visual":null,"format":"order",
               "options":["Pluck","Vibrate","Hear"],"question":"Put them in order.","set":null}],
             "result":null,"targetLanguage":null,"total":4,"trueFalseLabels":"trueFalse","onboardingMissions":null}
            """.trimIndent()
    }
}
