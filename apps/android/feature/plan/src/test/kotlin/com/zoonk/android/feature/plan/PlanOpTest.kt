package com.zoonk.android.feature.plan

import com.zoonk.android.feature.goalcontent.toTopicWords
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.PathPlanOperation
import com.zoonk.api.models.PlanSteeringMocksTurnsInner
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class PlanOpTest {
    @Test
    fun eachOperationEncodesAsTheContractTakesItAndReadsBack() {
        val sent =
            mapOf(
                PlanOp.Aim("B2") to """{"kind":"setAim","aim":"B2"}""",
                PlanOp.LanguageFocus("conversation") to """{"kind":"setLanguageFocus","focus":"conversation"}""",
                PlanOp.TargetDate(LocalDate.of(2027, 1, 31)) to """{"kind":"setTargetDate","targetDate":"2027-01-31"}""",
                PlanOp.FocusAreas(listOf("Math")) to """{"kind":"focusAreas","areas":["Math"]}""",
                PlanOp.FocusAreas(listOf("Science"), listOf(FocusPart("Science", "biology", listOf("s1")))) to
                    """{"kind":"focusAreas","areas":["Science"],"parts":[{"area":"Science","name":"biology","skillIds":["s1"]}]}""",
                PlanOp.RestoreAreas(listOf("Math")) to """{"kind":"restoreAreas","areas":["Math"]}""",
                PlanOp.SkipActivities(listOf("listening")) to """{"kind":"skipActivities","activities":["listening"]}""",
                PlanOp.RestoreActivities(listOf("speaking")) to """{"kind":"restoreActivities","activities":["speaking"]}""",
                PlanOp.Review(true, LocalDate.of(2026, 12, 17)) to """{"kind":"setReview","off":true,"until":"2026-12-17"}""",
                PlanOp.MockCadence("weekly") to """{"kind":"setMockCadence","cadence":"weekly"}""",
                PlanOp.WrittenCadence("finalWeeks") to """{"kind":"setWrittenCadence","cadence":"finalWeeks"}""",
                PlanOp.FullCourse(true) to """{"kind":"setFullCourse","fullCourse":true}""",
                PlanOp.BaseChoices(listOf(BaseChoice("k1", "quick"))) to
                    """{"kind":"setBaseChoices","choices":[{"skillId":"k1","choice":"quick"}]}""",
            )

        sent.forEach { (op, json) ->
            val encoded = ApiRequestJson.encodeToJsonElement(PathPlanOperation.serializer(), op.toOperation()!!)
            assertEquals(Json.parseToJsonElement(json), encoded)
            assertEquals(op, PlanOp.of(encoded.jsonObject))
        }
    }

    @Test
    fun anOperationOnlySavedChangesHaveReadsFromItsJson() {
        val saved =
            mapOf(
                PlanOp.ReduceAreas(listOf("Math")) to """{"kind":"reduceAreas","areas":["Math"]}""",
                PlanOp.SkipAreas(listOf("Math")) to """{"kind":"skipAreas","areas":["Math"]}""",
                PlanOp.AreaStart(listOf("Math"), pastBasics = true) to """{"kind":"setAreaStart","areas":["Math"],"start":"pastBasics"}""",
                PlanOp.AreaStart(listOf("Math"), pastBasics = false) to """{"kind":"setAreaStart","areas":["Math"],"start":"basics"}""",
                PlanOp.AddMockTurns(listOf(PlanSteeringMocksTurnsInner(null, kotlinx.datetime.LocalDate(2026, 12, 18)))) to
                    """{"kind":"addMockTurns","turns":[{"day":null,"from":"2026-12-18"}]}""",
                PlanOp.RemoveMockTurns(listOf(LocalDate.of(2026, 12, 18))) to """{"kind":"removeMockTurns","froms":["2026-12-18"]}""",
                PlanOp.DifficultyBias("harder") to """{"kind":"setDifficultyBias","bias":"harder"}""",
                PlanOp.Extras(listOf("s1")) to """{"kind":"setExtras","skillIds":["s1"]}""",
                PlanOp.MoveChapters(listOf("next", "out")) to
                    """{"kind":"moveChapters","moves":[{"skillIds":["s1"],"title":"At a café","to":"next"},{"skillIds":["s2"],"title":"Hobbies","to":"out"}]}""",
                PlanOp.EasyRound("At a café") to """{"kind":"addEasyRound","chapterId":"c1","id":"r1","title":"At a café"}""",
            )

        saved.forEach { (op, json) -> assertEquals(op, PlanOp.of(Json.parseToJsonElement(json).jsonObject)) }
    }

    @Test
    fun aNoticesNumberingLeavesTheTopic() {
        assertEquals("Noções de lógica", toTopicWords("12 Noções de lógica"))
        assertEquals("Identify the theme", toTopicWords("H18 - Identify the theme"))
        assertEquals("2026 in numbers", toTopicWords("2026 in numbers"))
    }
}
