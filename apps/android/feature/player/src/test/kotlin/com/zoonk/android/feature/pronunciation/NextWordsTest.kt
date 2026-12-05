package com.zoonk.android.feature.pronunciation

import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PronunciationReviewsNextDay
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.datetime.LocalDate
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Say it again with no word due names the day the next words come back, or draws the empty rows when none are scheduled. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class NextWordsTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun scheduledWordsShowTheirDayAndCount() {
        open(PronunciationReviewsNextDay(count = 3, day = NEXT_DAY))
        rule.onNodeWithText(appPlural(R.plurals.pronunciation_next_words, 3, 3)).assertExists()
        rule.onNodeWithText(appString(R.string.pronunciation_nothing_today)).assertExists()
        rule.onNodeWithText(appString(R.string.pronunciation_no_words)).assertDoesNotExist()
    }

    @Test
    @Config(qualifiers = "pt-w411dp-h891dp")
    fun oneScheduledWordReadsInTheLearnersLanguage() {
        open(PronunciationReviewsNextDay(count = 1, day = NEXT_DAY))
        rule.onNodeWithText("1 palavra difícil de falar volta").assertExists()
        rule.onNodeWithText("Nada para repetir hoje.").assertExists()
    }

    @Test
    fun nothingScheduledKeepsTheEmptyRows() {
        open(nextDay = null)
        rule.onNodeWithText(appString(R.string.pronunciation_no_words)).assertExists()
        rule.onNodeWithText(appString(R.string.pronunciation_nothing_today)).assertDoesNotExist()
    }

    private fun open(nextDay: PronunciationReviewsNextDay?) {
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val fake = FakePronunciationApi(reviews(nextDay = nextDay))
        val store = PronunciationStore(fake, cache) { "UTC" }
        val model = PronunciationViewModel(rule.activity).apply { start(GOAL_ID, fake.sentences, store) }
        rule.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState()) {
                    PronunciationRoundScreen(model.round!!, model, previewSpeech(), rememberAppNavigator(), buddy = null)
                }
            }
        }
    }

    private companion object {
        val NEXT_DAY = LocalDate(2026, 12, 8)
    }
}
