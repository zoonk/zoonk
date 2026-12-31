package com.zoonk.android.feature.story

import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

class SetStoryBeatsTest {
    private val stories = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.completionStories").orEmpty()).readText()).jsonObject

    private fun beats(name: String) =
        ApiJson.decodeFromJsonElement<StudyBlockCompletion>(stories.getValue(name)).storyBeats(StoryTask.Learn)

    @Test
    fun theLastLessonShowsItsChecksThenTheShareOfTheGoalStudied() {
        val story = beats("stage-end-exam")
        val done = requireNotNull((story.first() as StoryBeat.Done).stage)
        val end = requireNotNull((story.last() as StoryBeat.Block).stage)
        assertEquals(58L, done.goalLessonsDone)
        assertEquals(done.lessonsTotal, done.lessonsDone)
        assertEquals(done.number, end.number)
        assertEquals(0.1415, end.goal.after, 0.00001)
        assertEquals(17L, end.road.current?.number)
        assertNull((beats("explanation-end").last() as StoryBeat.Block).stage)
    }

    @Test
    fun theWeekClosesTodaysRingAndAsksForAReminderOnlyWhenCoreSaysSo() {
        val plain = beats("first-lesson-of-the-day").last() as StoryBeat.Week
        assertEquals(2, plain.week.daysStudied)
        assertNull(plain.reminder)

        val ask = beats("reminder-ask").last() as StoryBeat.Week
        assertEquals(StoryReminder("19:15", "America/Sao_Paulo"), ask.reminder)
    }

    @Test
    fun aFinishedBlockKeepsWhatHappenedAtEachStop() {
        val beat = beats("block-done-skipped-and-known").last() as StoryBeat.Block
        assertEquals(listOf(StopStatus.Done, StopStatus.Known, StopStatus.Done, StopStatus.Skipped), beat.stops.map { it.status })
        assertEquals(2, beat.lessonsDone)
        assertEquals(StopKind.Lesson, beat.nextKind)
        assertEquals(StopKind.Lesson, (beats("block-done").last() as StoryBeat.Block).nextKind)
    }

    @Test
    fun aStageCompletedWithoutAFightHasItsOwnScreen() {
        val beat = beats("stage-won-by-practice").last() as StoryBeat.StageWon
        assertEquals(true, beat.stage.number > 0 && beat.stage.lessonsDone > 0)
    }

    @Test
    fun theNextLevelComesAfterTheFinishedBlock() {
        val beats = beats("next-level")
        assertEquals(listOf("done", "block", "nextLevel"), beats.map { it.screen })
        assertEquals("Living on dividends", ((beats.last() as StoryBeat.NextLevel).offer as NextLevel.Level).title)
    }
}
