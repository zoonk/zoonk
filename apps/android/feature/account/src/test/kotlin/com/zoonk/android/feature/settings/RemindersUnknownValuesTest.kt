package com.zoonk.android.feature.settings

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.StudyReminder
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class RemindersUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aPhoneOfANewKindIsListedByItsName() {
        val app = AppContainer.preview(compose.activity)
        val viewModel = RemindersViewModel(app.reminders, app.newsletter)
        val shown = ShownWords(compose)

        fun words(reminder: StudyReminder) = shown.of { PushRows(reminder, thisPhone = false, viewModel) }

        assertEquals(words(knownValue("StudyReminder.push.phone.platform")), words(unknownValue("StudyReminder.push.phone.platform")))
    }
}
