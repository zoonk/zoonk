package com.zoonk.android.feature.story

import com.zoonk.api.ApiJson
import com.zoonk.api.models.OnboardingMissions
import org.junit.Assert.assertEquals
import org.junit.Test

class MissionDoneNextTest {
    /** A save's answer that finished Study tools while First steps waits on its lesson, as the API sends it. */
    private val saved: OnboardingMissions =
        ApiJson.decodeFromString(
            """
            {"finished":["studyTools"],"next":{"mission":"firstSteps","step":"lesson"},"missions":[
             {"done":3,"key":"firstSteps","state":"open","total":4,"steps":[{"key":"goal","state":"done"},
              {"key":"personalize","state":"done"},{"key":"lesson","state":"open"},{"key":"plan","state":"done"}]},
             {"done":6,"key":"studyTools","state":"done","total":6,"steps":[{"key":"askBuddy","state":"done"},
              {"key":"explain","state":"done"},{"key":"mindMap","state":"done"},{"key":"saveLesson","state":"done"},
              {"key":"upload","state":"done"},{"key":"editPlan","state":"done"}]},
             {"done":0,"key":"exams","state":"open","total":1,"steps":[{"blockedBy":"goal","key":"examGoal","state":"open"}]}]}
            """.trimIndent(),
        )

    @Test
    fun aFinishedMissionNamesTheOneTodayGoesOnTo() {
        val beat = saved.doneBeats("save").single()

        assertEquals("studyTools", beat.mission)
        assertEquals("firstSteps", beat.next)
        assertEquals(4, beat.nextSteps)
    }
}
