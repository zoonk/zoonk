package com.zoonk.api

import com.zoonk.api.models.AnytimeMockInput
import com.zoonk.api.models.AnytimeMockInputShape
import com.zoonk.api.models.AnytimeMockInputShapePractice
import com.zoonk.api.models.ItemSetListening
import com.zoonk.api.models.LanguageConversationIntro
import com.zoonk.api.models.MatchAnswer
import com.zoonk.api.models.MistakePracticePracticeInnerQuestionsInner
import com.zoonk.api.models.MistakeSnapshot
import com.zoonk.api.models.PlanChangeOperationsInner
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationGradedPiece
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyCheckpoint
import com.zoonk.api.models.StudyCheckpointRef
import com.zoonk.api.models.StudyMissionOpens
import com.zoonk.api.models.WrittenTestShape
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiJsonTest {
    @Serializable
    private data class OlderResponse(
        val studied: Boolean,
    )

    @Test
    fun aWeeklyConversationIntroDecodesAsAPracticeCallWithAPlanRole() {
        val intro =
            ApiJson.decodeFromString<LanguageConversationIntro>(
                """
                {"challenge":null,"character":{"name":"Linda","place":"Toronto","role":"Landlord"},
                "exam":null,"examTask":null,"kind":"practice","level":"A2","minutes":2,"objectives":[],
                "situation":"Call about a flat","targetLanguage":"en","title":"Renting a flat",
                "weeklyActivity":"conversation"}
                """.trimIndent(),
            )

        assertEquals(LanguageConversationIntro.Kind.PRACTICE, intro.kind)
        assertEquals("conversation", intro.weeklyActivity?.value)
    }

    @Test
    fun aMissionStillOpensPronunciationWhenOtherKindsHaveTheSameShape() {
        val opens = ApiJson.decodeFromString<StudyMissionOpens>("""{"kind":"pronunciation","estimatedMinutes":5}""")
        assertTrue(opens is StudyMissionOpens.StudyMissionOpensPronunciationValue)
    }

    @Test
    fun aSentenceGradeDecodesTheRestOfTheSentenceWithoutAStatus() {
        val grade =
            ApiJson.decodeFromString<PronunciationAnswerGrade>(
                """
                {"attemptId":"00000000-0000-4000-8000-000000000099","isCorrect":false,"pieces":[
                 {"text":"Questa è la ","status":null,"heard":null},{"text":"mia","status":"different","heard":"Livia"},
                 {"text":" casa","status":null,"heard":null}]}
                """.trimIndent(),
            )

        assertEquals(listOf(null, PronunciationGradedPiece.Status.DIFFERENT, null), grade.pieces.map { it.status })
        assertEquals("Livia", grade.pieces[1].heard)
    }

    @Test
    fun aMockCannotDecodeAsALessonCheckpoint() {
        val ref = """"kind":"boss","phase":null,"rematch":false"""
        val details = """"call":false,"passMark":75,"timeLimitMinutes":null"""
        val identity = """"mockIdentity":{"day":1,"fullLength":true}"""

        assertThrows(SerializationException::class.java) {
            val _ = ApiJson.decodeFromString<StudyCheckpointRef>("{$ref,\"mock\":true}")
        }
        assertThrows(SerializationException::class.java) {
            val _ = ApiJson.decodeFromString<StudyCheckpoint>("{$ref,$details,\"mock\":true}")
        }
        assertTrue(
            ApiJson.decodeFromString<StudyCheckpointRef>(
                "{$ref,$identity,\"mock\":true}",
            ) is StudyCheckpointRef.StudyCheckpointRefMockValue,
        )
        assertTrue(
            ApiJson.decodeFromString<StudyCheckpoint>(
                "{$ref,$details,$identity,\"mock\":true}",
            ) is StudyCheckpoint.StudyCheckpointMockValue,
        )
    }

    @Test
    fun aLessonCheckpointIgnoresAnAddedMockIdentity() {
        val ref = """"kind":"boss","mock":false,"phase":null,"rematch":false,"mockIdentity":{"day":1,"fullLength":true}"""
        val details = """"call":false,"passMark":75,"timeLimitMinutes":null"""

        assertTrue(ApiJson.decodeFromString<StudyCheckpointRef>("{$ref}") is StudyCheckpointRef.StudyCheckpointRefLessonValue)
        assertTrue(ApiJson.decodeFromString<StudyCheckpoint>("{$ref,$details}") is StudyCheckpoint.StudyCheckpointLessonValue)
    }

    @Test
    fun aMistakeSnapshotPreservesRawVisualFields() {
        val visual = """{"kind":"newVisual","size":3}"""
        val snapshot = ApiJson.decodeFromString<MistakeSnapshot>("""{"answer":"answer","question":"question","visual":$visual}""")

        assertEquals(ApiJson.parseToJsonElement(visual), snapshot.visual)
    }

    @Test
    fun aRequestedReplayAndAnUnfamiliarReturnReasonBothDecode() {
        assertEquals(StudyBlock.Returning.ASKED, ApiJson.decodeFromString<StudyBlock.Returning>("\"asked\""))
        assertEquals(
            StudyBlock.Returning.UNKNOWN_DEFAULT_OPEN_API,
            ApiJson.decodeFromString<StudyBlock.Returning>("\"lastChance\""),
        )
    }

    @Test
    fun aNewNumberOfListeningPlaysKeepsItsValue() {
        val listening =
            ApiJson.decodeFromString<ItemSetListening>(
                """{"audio":null,"plays":3,"task":null,"title":null,"transcript":null}""",
            )
        assertEquals(3.0, listening.plays, 0.0)
    }

    @Test
    fun aNestedPlanOperationLeavesTheOuterNoticeRouteAlone() {
        val request = """{"kind":"followNotice"}"""
        val operation = ApiJson.decodeFromString<PlanChangeOperationsInner>(request)
        assertEquals(request, ApiRequestJson.encodeToString(PlanChangeOperationsInner.serializer(), operation))
    }

    @Test
    fun anOlderResponseModelIgnoresFieldsAddedByTheServer() {
        val response = ApiJson.decodeFromString<OlderResponse>("""{"studied":true,"targetDateEstimated":true,"days":[]}""")
        assertEquals(OlderResponse(studied = true), response)
    }

    @Test
    fun notebookMatchReadsTheShownKeyAndWritesMissesInOrder() {
        val question =
            ApiJson.decodeFromString<MistakePracticePracticeInnerQuestionsInner>(
                """{"format":"matchPairs","itemId":"3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","key":[1,0],"left":["Mars","Moon"],"question":"Match the names.","right":["Satellite","Planet"],"skillId":"5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"}""",
            )
        assertEquals(listOf(1L, 0L), question.key)

        val reported = """{"matches":[1,0],"misses":[{"left":1,"right":1},{"left":0,"right":0}]}"""
        val answer = ApiJson.decodeFromString<MatchAnswer>(reported)
        assertEquals(reported, ApiRequestJson.encodeToString(MatchAnswer.serializer(), answer))
        assertEquals("""{"matches":[1,0]}""", ApiRequestJson.encodeToString(MatchAnswer(listOf(1L, 0L))))
    }

    @Test
    fun aBodyKeepsTheNullsItsContractRequiresAndLeavesOutWhatItDoesNotSet() {
        val half =
            AnytimeMockInputShape.AnytimeMockInputShapePracticeValue(
                AnytimeMockInputShapePractice(area = null, day = null, kind = AnytimeMockInputShapePractice.Kind.HALF),
            )
        assertEquals(
            """{"shape":{"area":null,"day":null,"kind":"half"}}""",
            ApiRequestJson.encodeToString(AnytimeMockInput.serializer(), AnytimeMockInput(shape = half)),
        )
    }

    @Test
    fun theWrittenTestIsSentAsItsOwnShape() {
        val written =
            AnytimeMockInputShape.WrittenTestShapeValue(
                WrittenTestShape(area = null, day = null, kind = WrittenTestShape.Kind.WRITTEN),
            )
        assertEquals(
            """{"shape":{"area":null,"day":null,"kind":"written"}}""",
            ApiRequestJson.encodeToString(AnytimeMockInput.serializer(), AnytimeMockInput(shape = written)),
        )
    }
}
