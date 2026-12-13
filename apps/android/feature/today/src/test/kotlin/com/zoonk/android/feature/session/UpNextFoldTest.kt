package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.feature.warmup.WARM_UP_ID
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LessonReadiness
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class UpNextFoldTest {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun aGuessWhileTheLessonIsWrittenStaysAsTheBookOpensAndCloses() {
        val restoration = StateRestorationTester(rule)
        val harness =
            UpNextHarness(readiness = {
                UpNextHarness.readiness(LessonReadiness.Status.GENERATING, warmUpId = UUID.fromString(WARM_UP_ID))
            })
        restoration.setContent { ZoonkTheme { harness.Screen(UpNextHarness.shown("lesson-being-written")) } }
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.warm_up_play_quiz)).performClick()
        rule.onNodeWithText("To put the bees to sleep").performScrollTo().performClick()

        rule.unfoldBook(folds)
        val answer = rule.onNodeWithText(appString(R.string.player_verdict_guess)).getUnclippedBoundsInRoot()
        assertTrue("the guessed card is on the page after the fold: $answer", answer.left >= 426.dp)

        // Android recreates the screen as the book folds; window-testing tells the new one of no fold, so it's one column.
        restoration.emulateSavedInstanceStateRestore()
        rule.onNodeWithText(appString(R.string.player_verdict_guess)).assertExists()

        rule.unfoldBook(folds)
        rule.onNodeWithText(appString(R.string.player_verdict_guess)).assertExists()
    }
}
