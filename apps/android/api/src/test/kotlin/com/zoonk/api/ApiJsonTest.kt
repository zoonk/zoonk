package com.zoonk.api

import com.zoonk.api.models.AnytimeMockInput
import com.zoonk.api.models.AnytimeMockInputShape
import com.zoonk.api.models.AnytimeMockInputShapePractice
import com.zoonk.api.models.ItemSetListening
import com.zoonk.api.models.MistakeSnapshot
import com.zoonk.api.models.PlanChangeOperationsInner
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationGradedPiece
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyCheckpoint
import com.zoonk.api.models.StudyCheckpointRef
import com.zoonk.api.models.StudyMissionOpens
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
}
