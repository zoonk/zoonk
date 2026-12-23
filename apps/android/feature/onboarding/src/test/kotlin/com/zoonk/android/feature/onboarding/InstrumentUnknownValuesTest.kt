package com.zoonk.android.feature.onboarding

import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.api.models.InstrumentChoice
import org.junit.Assert.assertEquals
import org.junit.Test

class InstrumentUnknownValuesTest {
    @Test
    fun anInstrumentOfANewFamilyIsDrawnAsANoteAndPlayedRatherThanSung() {
        val new = unknownValue<InstrumentChoice>("InstrumentChoice.family")

        assertEquals(R.drawable.ic_music_note, new.icon)
        assertEquals(R.string.onboarding_level_played_title, new.levelTitle)
        assertEquals(R.string.onboarding_level_played_songs, new.levelWords("advanced"))
        assertEquals(listOf(new), listOf(new).pickable)
    }

    @Test
    fun anInstrumentThisBuildCannotSaveIsShownWhereItIsTaughtAndNotOffered() {
        val known = knownValue<InstrumentChoice>("InstrumentChoice.id")
        val new = unknownValue<InstrumentChoice>("InstrumentChoice.id")

        assertEquals(known.icon, new.icon)
        assertEquals(known.levelTitle, new.levelTitle)
        assertEquals(listOf(known), listOf(new, known).pickable)
    }
}
