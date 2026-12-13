package com.zoonk.android.feature.player

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathChapterLesson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NextLessonTest {
    private fun lessons(vararg lessons: Pair<String, String>): List<PathChapterLesson> =
        lessons.mapIndexed { index, (plan, state) ->
            ApiJson.decodeFromString(
                PathChapterLesson.serializer(),
                """{"lessonId":"${id(index)}","minutes":5,"plan":"$plan","skillIds":[],"state":"$state","title":"Lesson","written":true}""",
            )
        }

    private fun id(index: Int) = "00000000-0000-4000-8000-0000000000%02d".format(java.util.Locale.ROOT, index)

    @Test
    fun aPlannedLessonLeadsToTheNextPlannedOneNotDone() {
        val chapter =
            lessons("planned" to "done", "notPlanned" to "upcoming", "planned" to "done", "setAside" to "upcoming", "planned" to "upcoming")

        assertEquals(id(4), nextPlannedLesson(chapter, id(0))?.lessonId?.toString())
    }

    @Test
    fun aLessonThePlanLeavesOutLeadsNowhere() {
        val chapter = lessons("notPlanned" to "done", "planned" to "upcoming")

        assertNull(nextPlannedLesson(chapter, id(0)))
    }

    @Test
    fun aSetAsideLessonTheFinishMadePlannedLeadsToThePlansNextLesson() {
        val finished = lessons("planned" to "done", "planned" to "done", "notPlanned" to "upcoming", "planned" to "upcoming")

        assertEquals(id(3), nextPlannedLesson(finished, id(1))?.lessonId?.toString())
    }

    @Test
    fun theLastPlannedLessonLeadsNowhere() {
        val chapter = lessons("planned" to "done", "notPlanned" to "upcoming")

        assertNull(nextPlannedLesson(chapter, id(0)))
    }
}
