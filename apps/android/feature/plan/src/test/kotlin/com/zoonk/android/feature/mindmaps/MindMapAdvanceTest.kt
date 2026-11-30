package com.zoonk.android.feature.mindmaps
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MindMapAdvanceTest {
    @Test fun aMapStillLoadingCannotBeSkippedByNext() {
        assertFalse(Slide.Loading(null).canAdvance)
    }

    @Test fun anUnavailableMapCannotTrapTheReader() {
        assertTrue(Slide.Gone(null).canAdvance)
        assertFalse(Slide.Failed(null) {}.canAdvance)
    }
}
