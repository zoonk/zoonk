package com.zoonk.android.feature.tutor

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TutorFigure
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class TeachingUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aDrawingInANewFormShowsAsAnyOtherWithNoNameForIt() {
        val shown = ShownWords(compose)

        fun frame(figure: TutorFigure) = shown.of { FigureFrame(figure) }

        fun card(change: TeachingChange) =
            shown.of {
                TeachingCard(change.copy(status = TeachingChange.Status.APPLIED), figure = null, TutorConversationState(), onDecide = {})
            }

        assertEquals(frame(knownValue("TutorFigure.form")), frame(unknownValue("TutorFigure.form")))
        val diagrams = appString(R.string.tutor_diagrams)
        val known = card(knownValue("TeachingChange.form"))
        assertTrue(diagrams in known)
        assertEquals(known - diagrams, card(unknownValue("TeachingChange.form")))
    }
}
