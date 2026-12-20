package com.zoonk.android.ui.components

import org.junit.Assert.assertEquals
import org.junit.Test

class MarkLetterTest {
    @Test
    fun keepsANameThatStartsWithAnEmojiOrAnAccentWhole() {
        assertEquals("🎸", markLetter("🎸 Guitar"))
        assertEquals("É", markLetter(" école"))
        assertEquals("", markLetter("  "))
    }
}
