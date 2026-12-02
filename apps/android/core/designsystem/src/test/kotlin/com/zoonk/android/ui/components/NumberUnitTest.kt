package com.zoonk.android.ui.components

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale

/** A number field puts its unit where the learner's language writes it. */
@RunWith(AndroidJUnit4::class)
class NumberUnitTest {
    @Test fun moneyTakesTheLearnersOwnSide() {
        assertTrue(unitBeforeNumber("R$", Locale.forLanguageTag("pt-BR")))
        assertTrue(unitBeforeNumber("$", Locale.ENGLISH))
        assertFalse(unitBeforeNumber("€", Locale.GERMAN))
    }

    @Test fun anyOtherUnitFollowsTheNumber() {
        assertFalse(unitBeforeNumber("kg", Locale.ENGLISH))
        assertFalse(unitBeforeNumber("°", Locale.ENGLISH))
    }
}
