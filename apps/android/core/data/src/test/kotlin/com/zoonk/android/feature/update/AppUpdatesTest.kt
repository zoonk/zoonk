package com.zoonk.android.feature.update

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AppUpdatesTest {
    private val preferences =
        ApplicationProvider.getApplicationContext<Context>().getSharedPreferences(AppUpdates.FILE, Context.MODE_PRIVATE)
    private var inStore: Boolean? = true

    private fun app(version: String = "2.13.0") =
        AppUpdates(preferences, version, store = { inStore }, scope = CoroutineScope(Dispatchers.Unconfined))

    @Test
    fun anAnswerShowsNothingUntilTheNextOpening() {
        val app = app()
        app.opened { true }

        app.answered(isRequired = true)
        assertFalse(app.isShown.value)

        // A rotation or a fold brings the window up again without the app having left.
        app.opened { true }
        assertFalse(app.isShown.value)

        app.left()
        app.opened { true }
        assertTrue(app.isShown.value)
    }

    @Test
    fun itNeverCoversWhatIsOpenAndWaitsForAnOpeningWithNothingOpen() {
        app().answered(isRequired = true)
        val app = app()

        var hasLesson = true
        val window = { !hasLesson }
        app.opened(isAtRest = window)
        assertFalse(app.isShown.value)

        // The lesson closed: still nothing until the app is opened again.
        hasLesson = false
        app.opened(isAtRest = window)
        assertFalse(app.isShown.value)

        app.left()
        app.opened(isAtRest = window)
        assertTrue(app.isShown.value)
    }

    @Test
    fun aWindowWithNothingOpenNeverCoversTheLessonInAnother() {
        app().answered(isRequired = true)
        val app = app()
        var hasLesson = true
        val lesson = { !hasLesson }
        app.opened(isAtRest = lesson)

        app.left()
        app.opened { true }
        assertFalse(app.isShown.value)

        hasLesson = false
        app.left()
        app.opened { true }
        assertTrue(app.isShown.value)

        // Android gives back a window whose lesson was open when it reclaimed the app.
        app.opened(restoresWork = true) { true }
        assertFalse(app.isShown.value)

        hasLesson = true
        app.closed(lesson)
        app.left()
        app.opened { true }
        assertTrue(app.isShown.value)
    }

    @Test
    fun updateIsOfferedOnlyWhileTheStoresLatestAnswerHasOne() =
        runTest {
            val app = app()
            assertFalse(app.isOffered.value)

            for (answer in listOf(true, null, true, false)) {
                inStore = answer
                app.askStore()
                assertEquals(answer == true, app.isOffered.value)
            }
            assertFalse(app.isShown.value)
        }

    @Test
    fun theScreenGoesWhenTheApiSupportsTheBuildAgainOrTheStoreTakesTheUpdateBack() {
        app().answered(isRequired = true)
        val app = app().apply { opened { true } }
        assertTrue(app.isShown.value)

        app.answered(isRequired = false)
        assertFalse(app.isShown.value)

        app.answered(isRequired = true)
        app.left()
        inStore = false
        app.opened { true }
        assertFalse(app.isShown.value)
    }

    @Test
    fun nobodyIsSentToAnUpdateTheirStoreHasNotConfirmed() {
        for (answer in listOf(false, null)) {
            inStore = answer
            app().answered(isRequired = true)
            val app = app().apply { opened { true } }
            assertFalse(app.isShown.value)
            app.answered(isRequired = false)
        }
    }

    @Test
    fun offlineTheStoresLastAnswerHolds() {
        app().answered(isRequired = true)
        inStore = null

        assertTrue(app().apply { opened { true } }.isShown.value)
    }

    @Test
    fun anUpdatedBuildStartsClean() {
        app().answered(isRequired = true)

        assertFalse(app(version = "2.14.0").apply { opened { true } }.isShown.value)
    }
}
