package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonCompletionPlacementOffer
import com.zoonk.api.models.LibraryLessonCompletionPlacementOfferLevelTestOut
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class LessonEndUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aCheckThisBuildCannotOpenIsNotOffered() {
        val offer = unknownValue<LibraryLessonCompletion>("LibraryLessonCompletion.placementOffer").placementOffer!!
        val level =
            LibraryLessonCompletionPlacementOffer.LibraryLessonCompletionPlacementOfferLevelTestOutValue(
                unknownValue<LibraryLessonCompletionPlacementOfferLevelTestOut>("LibraryLessonCompletionPlacementOfferLevelTestOut.level"),
            )

        assertNull(offer.route())
        assertNull(level.route())
        assertTrue(ShownWords(compose).isEmpty { LevelCheckOffer(offer, dismissing = false, failed = false, onOpen = {}, onDismiss = {}) })
    }
}
