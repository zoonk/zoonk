package com.zoonk.android.feature.brands

import android.content.Context
import androidx.lifecycle.SavedStateHandle
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.player.model.StepContent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import kotlin.time.Duration.Companion.days

@RunWith(AndroidJUnit4::class)
class LeftLessonTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private var now = 0L
    private val left = LeftLessons(context.getSharedPreferences(LeftLessons.FILE, 0)) { now }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val brands = BrandsStore(OfflineBrands, AppCache(FakeSession(null as AuthenticatedSession?), scope))
    private val lesson = CompanyLessonFixtures.lesson(hasNext = false)

    @Test
    fun aLessonLeftHalfwayOpensWhereTheyWereWithWhatTheyAnswered() {
        val first = open()
        first.goOn()
        first.goOn()
        first.goOn()
        first.goBack()

        assertEquals(2, open().position)
    }

    @Test
    fun whatTheySortedIsStillThere() {
        val sortAt = lesson.steps.indexOfFirst { it.content is StepContent.Activity }
        val first = open()
        repeat(sortAt) { first.goOn() }
        first.sort(assignmentAnswer(CompanyLessonFixtures.groups))
        first.goOn()

        val again = open()
        assertEquals(sortAt, again.position)
        assertTrue(again.showsAnswer)
        assertEquals(first.sortResult, again.sortResult)
    }

    @Test
    fun aFinishedLessonStartsOverHoweverFarBackTheyWentInIt() {
        val first = open()
        while (first.position < lesson.steps.lastIndex) {
            first.sort(assignmentAnswer(CompanyLessonFixtures.groups))
            first.goOn()
        }
        first.goBack()

        assertEquals(0, open().position)
    }

    @Test
    fun aLessonLeftAMonthAgoStartsOver() {
        open().goOn()
        now = 30.days.inWholeMilliseconds

        assertEquals(0, open().position)
    }

    private fun open() =
        CompanyLessonViewModel(
            lesson,
            PageLessonAddress("marlowick", "send-invoices", "first", "en"),
            SavedStateHandle(),
            brands,
            FinishedLessons(context.getSharedPreferences(FinishedLessons.FILE, 0)),
            left,
        )
}
