package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.languageAimOf
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageAim
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.time.LocalDate

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h1600dp")
class LanguageAimSheetTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun eachAimSaysWhenItIsReachedAsMainDoes() {
        val aim = ApiJson.decodeFromString(LanguageAim.serializer(), languageAimOf("B1", targetLanguage = "fr"))
        compose.setContent {
            ZoonkTheme {
                LanguageAimSheet(
                    "B1",
                    aim.choices,
                    onDismiss = {},
                    onPick = {},
                    endDate = PlanForecast.On(LocalDate.of(2027, 3, 1), year = false),
                    endDates =
                        mapOf(
                            "A2" to null,
                            "B2" to PlanForecast.On(LocalDate.of(2031, 1, 1), year = true),
                            "C1" to PlanForecast.Beyond,
                        ),
                )
            }
        }

        compose.waitUntilAtLeastOneExists(hasText(appString(R.string.onboarding_aim_beyond)))
        compose
            .onNodeWithText(
                appString(R.string.onboarding_aim_around_month, formatDate(LocalDate.of(2027, 3, 1), appLocale(), DateStyle.Month)),
            ).assertExists()
        compose
            .onNodeWithText(
                appString(
                    R.string.onboarding_aim_around_year,
                    formatPlanDate(LocalDate.of(2031, 1, 1), LocalDate.of(2031, 1, 1), appLocale(), year = true),
                ),
            ).assertExists()
    }
}
