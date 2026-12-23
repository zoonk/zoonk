package com.zoonk.android.feature.mistakes

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.unknownValue
import com.zoonk.api.models.Mistake
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MistakeUnknownCauseTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aMistakeWithACauseThisBuildDoesNotKnowIsListedWithoutOne() {
        val mistake = unknownValue<Mistake>("Mistake.cause")
        var label: String? = "not composed"

        compose.setContent { label = mistake.cause?.let { causeLabel(it) } }
        compose.waitForIdle()

        assertEquals(null, label)
    }
}
