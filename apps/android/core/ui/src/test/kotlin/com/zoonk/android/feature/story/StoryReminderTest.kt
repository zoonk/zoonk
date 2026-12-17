package com.zoonk.android.feature.story

import android.Manifest
import android.app.Application
import android.app.NotificationManager
import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.today.StudiedDay
import com.zoonk.android.feature.today.StudiedWeek
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.datetime.DatePeriod
import kotlinx.datetime.LocalDate
import kotlinx.datetime.plus
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w390dp-h850dp")
class StoryReminderTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val notifications = shadowOf(app.getSystemService(NotificationManager::class.java))

    @Before
    fun allowNotifications() {
        shadowOf(app.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = ReminderStoryActivity::class.java.name
                packageName = app.packageName
            },
        )
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        notifications.setNotificationsEnabled(true)
    }

    @After
    fun stop() = scope.cancel()

    private fun story(
        reminders: FakeReminders,
        test: (ActivityScenario<ReminderStoryActivity>) -> Unit,
    ) {
        ReminderStoryFixture.reminders = reminders.store(scope)
        ActivityScenario.launch(ReminderStoryActivity::class.java).use(test)
    }

    private fun remindMe() = compose.onNodeWithText(appString(R.string.reminders_remind_me)).performClick()

    private fun assertOnNextScreen(shown: Boolean) =
        compose.onAllNodesWithText(appString(R.string.player_lesson_complete)).assertCountEquals(if (shown) 1 else 0)

    @Test
    fun remindMeSavesTheTimeOnceAndGoesOnThroughARecreation() = saving(succeeds = true)

    @Test
    fun aReminderThatDidntSaveSaysSoAndCanBeAskedAgain() = saving(succeeds = false)

    private fun saving(succeeds: Boolean) {
        val held = CompletableDeferred<Unit>()
        val reminders =
            FakeReminders {
                held.await()
                if (!succeeds) throw ApiException(ApiError.Network)
            }
        story(reminders) { scenario ->
            remindMe()
            compose.waitForIdle()
            listOf("w800dp-h900dp", "w390dp-h850dp").forEach {
                setWindowQualifiers(it)
                scenario.recreate()
                compose.waitForIdle()
                compose.onNodeWithText(appString(R.string.ceremony_not_now)).assertIsNotEnabled()
            }

            held.complete(Unit)
            compose.waitForIdle()

            assertOnNextScreen(succeeds)
            assertEquals(if (succeeds) listOf("19:15") else emptyList<String>(), reminders.turnedOnAt)
            assertEquals(1, reminders.claims)
            if (!succeeds) compose.onNodeWithText(appString(R.string.suggestion_save_failed)).assertIsDisplayed()
        }
    }

    @Test
    fun notNowGoesOnAndTurnsNothingOn() {
        val reminders = FakeReminders()
        story(reminders) {
            compose.onNodeWithText(appString(R.string.ceremony_not_now)).performClick()
            compose.waitForIdle()

            assertOnNextScreen(true)
            assertEquals(emptyList<String>(), reminders.turnedOnAt)
            assertEquals(1, reminders.claims)

            // Answered, the week no longer asks: back on it, it's the week and Continue.
            compose.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
            compose.waitForIdle()
            compose.onAllNodesWithText(appString(R.string.story_reminder_title)).assertCountEquals(0)
            compose.onAllNodesWithText(appString(R.string.ceremony_not_now)).assertCountEquals(0)
        }
    }

    @Test
    fun blockedNotificationsOfferAndroidsSettingsInsteadOfAPromiseThatWontArrive() {
        notifications.setNotificationsEnabled(false)
        val reminders = FakeReminders()
        story(reminders) {
            remindMe()
            compose.waitForIdle()

            compose.onNodeWithText(appString(R.string.reminders_open_settings)).assertIsDisplayed()
            assertOnNextScreen(false)
            assertEquals(emptyList<String>(), reminders.turnedOnAt)
        }
    }
}

private object ReminderStoryFixture {
    lateinit var reminders: StudyReminderStore
}

class ReminderStoryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val monday = LocalDate(2026, 12, 7)
        val week = StudiedWeek(List(7) { StudiedDay(monday.plus(DatePeriod(days = it)), studied = it == 2) }, LocalDate(2026, 12, 9))
        setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalStoryHost provides StoryHost(reminders = ReminderStoryFixture.reminders)) {
                    Story(
                        beats =
                            listOf(
                                StoryBeat.Week("week", week, StoryReminder("19:15", "America/Sao_Paulo")),
                                StoryBeat.Done("done", StoryTask.Learn, 10, 1, 1),
                            ),
                        live = true,
                        onClose = {},
                        navigate = {},
                    )
                }
            }
        }
    }
}
