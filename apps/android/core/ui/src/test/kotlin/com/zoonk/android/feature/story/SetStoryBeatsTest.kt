package com.zoonk.android.feature.story

import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.today.StudiedDay
import com.zoonk.android.feature.today.StudiedWeek
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.datetime.DatePeriod
import kotlinx.datetime.LocalDate
import kotlinx.datetime.plus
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
    fun theWeekClosesTodaysRingAndAsksForAReminderOnlyWhenCoreSaysSo() {
        val plain = beats("first-lesson-of-the-day").last() as StoryBeat.Week
        assertEquals(2, plain.week.daysStudied)
        assertNull(plain.reminder)

        val ask = beats("reminder-ask").last() as StoryBeat.Week
        assertEquals(StoryReminder("19:15", "America/Sao_Paulo"), ask.reminder)
    }

    @Test
    fun aFinishedSetKeepsWhatHappenedAtEachStop() {
        val beat = beats("set-done-skipped-and-known").last() as StoryBeat.SetDone
        assertEquals(listOf(StopStatus.Done, StopStatus.Known, StopStatus.Done, StopStatus.Skipped), beat.stops.map { it.status })
        assertEquals(2, beat.lessonsDone)
        assertNull(beat.nextKind)
        assertEquals(StopKind.Lesson, (beats("set-done").last() as StoryBeat.SetDone).nextKind)
    }

    @Test
    fun theNextLevelComesAfterTheFinishedSet() {
        val beats = beats("next-level")
        assertEquals(listOf("done", "setDone", "nextLevel"), beats.map { it.screen })
        assertEquals("Living on dividends", ((beats.last() as StoryBeat.NextLevel).offer as NextLevel.Level).title)
    }

    @Test
    fun tomorrowShowsBesideTodayOnASundayToo() {
        val monday = LocalDate(2026, 12, 7)
        val days = List(7) { StudiedDay(monday.plus(DatePeriod(days = it)), studied = it == 6) }
        val sunday = days.last().date

        val shown = shownDays(StudiedWeek(days, today = sunday), withTomorrow = true)
        assertEquals(7, shown.size)
        assertEquals(listOf(sunday, sunday.plus(DatePeriod(days = 1))), shown.takeLast(2).map { it.date })
        assertEquals(days, shownDays(StudiedWeek(days, today = monday), withTomorrow = true))
        assertEquals(days, shownDays(StudiedWeek(days, today = sunday), withTomorrow = false))
    }
}
