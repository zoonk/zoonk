package com.zoonk.android.feature.memory

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.unknownValue
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MemoryUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aNoteLearnedInAWayThisBuildDoesNotKnowDoesNotSayHow() {
        val newOrigin = unknownValue<MemoryFact>("MemoryFact.origin")
        val facts =
            listOf(
                newOrigin,
                newOrigin.copy(origin = MemoryFact.Origin.SAID, source = unknownValue<MemorySource>("MemorySource.kind")),
            )
        val shown = mutableListOf<String?>()

        compose.setContent { facts.forEach { shown += sourceName(it) } }
        compose.waitForIdle()

        assertEquals(listOf<String?>(null, null), shown.take(facts.size))
    }
}
