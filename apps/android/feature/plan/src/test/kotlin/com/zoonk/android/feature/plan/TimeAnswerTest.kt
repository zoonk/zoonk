package com.zoonk.android.feature.plan

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.time.LocalDate

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en-rUS")
class TimeAnswerTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun theTimeSuggestionMarksAnEstimatedExamDate() {
        compose.setContent {
            ZoonkTheme {
                TimeAnswer(
                    date = GoalDate(kotlinx.datetime.LocalDate(2027, 11, 14), namedMonth = false, estimated = true),
                    exam = true,
                    line = TimeLine.Suggest(minutes = 20, focus = false),
                    offer = null,
                    onRetry = {},
                    onUseOffer = {},
                    today = LocalDate.of(2027, 10, 1),
                )
            }
        }

        compose.onNodeWithText("~November\u00a014", substring = true).assertIsDisplayed()
    }
}
