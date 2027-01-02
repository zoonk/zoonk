package com.zoonk.android.feature.player.drawing

import com.zoonk.android.feature.player.engine.DrawnWork
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.drawnPlay
import com.zoonk.android.feature.player.engine.keepDrawnWork
import com.zoonk.android.feature.player.engine.playedSteps
import com.zoonk.android.feature.player.engine.recordPlace
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.api.models.LessonPlaceExample
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class DrawnPlayTest {
    private val steps = DrawnLessons.lesson(DrawnLessons.GEARS).playedSteps
    private val watch = steps.firstNotNullOf { it.drawnPlay as? DrawnScreen.Watch }
    private val tries = steps.mapNotNull { it.drawnPlay as? DrawnScreen.Try }
    private val gears = tries.first()

    private fun DrawnPlay.wait(still: Boolean = false): DrawnPlay {
        checkNotNull(waitMillis(still)) { "It waits for the learner" }
        return elapsed()
    }

    private fun opened(
        screen: DrawnScreen.Played,
        work: DrawnWork? = null,
        isPast: Boolean = false,
    ) = DrawnPlay.of(screen, work, isPast)

    @Test
    fun whatCameOutOfAWatchWaitsForItsFilm() {
        val pressed = opened(watch).press()
        val running = pressed.wait()

        assertEquals(DrawingRun.Running, running.show.run)
        assertNull(running.result)
        assertNull(running.work)
        val film = watch.drawing.places[watch.place].filmMillis
        assertTrue(running.waitMillis(still = false)!! >= film)

        val after = running.wait()
        assertEquals(DrawnResult("Subida pesada", watch.content.after, FeedbackTone.Neutral), after.result)
        assertNull(after.waitMillis(still = false))
        assertEquals(DrawnWork(watch.place), after.work)
    }

    /** Before that, a screen reader would tell what comes out of it. */
    @Test
    fun aDrawingSaysWhatItShowsOnlyOnceItHasRun() {
        val running = opened(watch).press().wait()
        val label = watch.drawing.places[watch.place].label

        assertNull(watch.drawing.label(opened(watch).show))
        assertNull(watch.drawing.label(running.show))
        assertEquals(label, watch.drawing.label(running.wait().show))
    }

    @Test
    fun seenAgainItGoesSlowerWithItsWordsStillThere() {
        val again =
            opened(watch)
                .press()
                .wait()
                .wait()
                .replay()

        assertTrue(again.isBusy)
        assertEquals(again.result, again.wait().wait().result)
        assertTrue(again.show.pace > 1f)
        assertFalse(
            again
                .wait()
                .wait()
                .wait()
                .isBusy,
        )
    }

    @Test
    fun aMissSaysWhyAndLeavesWithTheNextMove() {
        val miss = gears.content.misses.first()
        val place = miss.places.first().toInt()
        val answered = opened(gears).move(place).press().wait()

        assertEquals(DrawnResult(miss.word, miss.line, FeedbackTone.Almost), answered.result)
        assertTrue(answered.canMove)

        val right =
            answered.move(
                gears.content.works.places
                    .first()
                    .toInt(),
            )
        assertNull(right.result)
        assertEquals(
            FeedbackTone.Right,
            right
                .press()
                .wait()
                .result
                ?.tone,
        )
        assertFalse(right.press().wait().canMove)
    }

    @Test
    fun nothingMovesWhileItRuns() {
        val running = opened(gears).press()

        assertFalse(running.canMove)
        assertEquals(
            running,
            running.move(
                gears.content.works.places
                    .first()
                    .toInt(),
            ),
        )
        assertEquals(running, running.press())
    }

    @Test
    fun aSurpriseIsNobodysMistakeAndOnlyHasItsButton() {
        val surprise = tries.first { it.content.surprise == true }
        val play = opened(surprise)

        assertFalse(play.canMove)
        assertEquals(
            FeedbackTone.Neutral,
            play
                .press()
                .wait()
                .result
                ?.tone,
        )
        assertTrue(surprise.isDoneAt(surprise.start))
    }

    @Test
    fun aTryTheyPassedShowsWhatTheyDidOrWhatWorks() {
        val right =
            gears.content.works.places
                .first()
                .toInt()

        assertEquals(right, opened(gears, isPast = true).show.place)
        assertEquals(FeedbackTone.Right, opened(gears, isPast = true).result?.tone)
        assertFalse(opened(gears, isPast = true).canMove)

        val missed =
            gears.content.misses
                .first()
                .places
                .first()
                .toInt()
        assertEquals(FeedbackTone.Almost, opened(gears, DrawnWork(missed)).result?.tone)
        assertNull(opened(gears, DrawnWork(missed, isTried = false)).result)
    }

    @Test
    fun theLessonWaitsForAWatchAndEachTry() {
        val opened = LessonPlayerState.initial("lesson", steps, now = 0)

        for (step in steps.filter { it.drawnPlay != null }) {
            val screen = step.drawnPlay!!
            val shown = opened.copy(position = opened.queue.indexOf(step.id))
            assertFalse(shown.screen().canGoForward)
            assertEquals(screen.press, shown.screen().primary?.words)

            val left = shown.keepDrawnWork(step.id, DrawnWork(screen.start, isTried = false))
            assertFalse(left.screen().canGoForward)

            val done = shown.keepDrawnWork(step.id, opened(screen, isPast = true).work!!)
            assertTrue(done.screen().canGoForward)
            assertNull(done.screen().primary?.words)
            assertTrue(shown.copy(passed = setOf(step.id)).screen().canGoForward)
        }
        val read = steps.first { (it.content as? StepContent.Explanation)?.drawn is DrawnScreen.Still }
        assertTrue(opened.copy(position = opened.queue.indexOf(read.id)).screen().canGoForward)
    }

    @Test
    fun aDrawingAlreadyPlayedIsKeptWithThePlace() {
        val step = steps.first { it.drawnPlay is DrawnScreen.Watch }
        val fresh = LessonPlayerState.initial("lesson", listOf(step, steps.last()), 0)
        val action = LessonAction.DrawnWorked(step.id, DrawnWork(watch.place))
        val left = reduce(fresh, action, 1).recordPlace(fresh, action)

        assertEquals(listOf(LessonPlaceExample(shown = 1, stepId = UUID.fromString(step.id))), left.localPlace?.examples)
    }

    @Test
    fun theBuddyOffersHelpAfterTwoMissedTriesUntilOneWorks() {
        val step = steps.first { it.drawnPlay == gears }
        val start = LessonPlayerState.initial("lesson", steps, now = 0).let { it.copy(position = it.queue.indexOf(step.id)) }
        val missed =
            gears.content.misses
                .first()
                .places
                .first()
                .toInt()
        val miss = { state: LessonPlayerState ->
            state.keepDrawnWork(step.id, DrawnWork(missed, isTried = false)).keepDrawnWork(step.id, DrawnWork(missed))
        }

        val once = miss(start)
        assertFalse(once.screen().isStruggling)

        val twice = miss(once)
        assertTrue(twice.screen().isStruggling)
        assertFalse(twice.keepDrawnWork(step.id, opened(gears, isPast = true).work!!).screen().isStruggling)
    }

    private companion object {
    }
}
