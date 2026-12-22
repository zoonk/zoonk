package com.zoonk.android.feature.update

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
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
        app.opened(isAtRest = true)

        app.answered(isRequired = true)
        assertFalse(app.isShown.value)

        // A rotation or a fold brings the window up again without the app having left.
        app.opened(isAtRest = true)
        assertFalse(app.isShown.value)

        app.left()
        app.opened(isAtRest = true)
        assertTrue(app.isShown.value)
    }

    @Test
    fun itNeverCoversWhatIsOpenAndWaitsForAnOpeningWithNothingOpen() {
        app().answered(isRequired = true)
        val app = app()

        app.opened(isAtRest = false)
        assertFalse(app.isShown.value)

        // The lesson closed: still nothing until the app is opened again.
        app.opened(isAtRest = true)
        assertFalse(app.isShown.value)

        app.left()
        app.opened(isAtRest = true)
        assertTrue(app.isShown.value)
    }

    @Test
    fun theScreenGoesWhenTheApiSupportsTheBuildAgainOrTheStoreTakesTheUpdateBack() {
        app().answered(isRequired = true)
        val app = app().apply { opened(isAtRest = true) }
        assertTrue(app.isShown.value)

        app.answered(isRequired = false)
        assertFalse(app.isShown.value)

        app.answered(isRequired = true)
        app.left()
        inStore = false
        app.opened(isAtRest = true)
        assertFalse(app.isShown.value)
    }

    @Test
    fun nobodyIsSentToAnUpdateTheirStoreHasNotConfirmed() {
        for (answer in listOf(false, null)) {
            inStore = answer
            app().answered(isRequired = true)
            val app = app().apply { opened(isAtRest = true) }
            assertFalse(app.isShown.value)
            app.answered(isRequired = false)
        }
    }

    @Test
    fun offlineTheStoresLastAnswerHolds() {
        app().answered(isRequired = true)
        inStore = null

        assertTrue(app().apply { opened(isAtRest = true) }.isShown.value)
    }

    @Test
    fun anUpdatedBuildStartsClean() {
        app().answered(isRequired = true)

        assertFalse(app(version = "2.14.0").apply { opened(isAtRest = true) }.isShown.value)
    }
}
