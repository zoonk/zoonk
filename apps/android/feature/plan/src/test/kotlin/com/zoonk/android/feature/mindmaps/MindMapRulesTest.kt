package com.zoonk.android.feature.mindmaps

import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import org.junit.Assert.assertEquals
import org.junit.Test

class MindMapRulesTest {
    @Test
    fun aRefusalOrALostConnectionShowsUntilANewerReadReplacesIt() {
        assertEquals(MindMapShown.Unreachable, shownMindMap(MindMapShown.Drawing, MindMapLocal(unreachable = true)))
        assertEquals(
            MindMapShown.Refused,
            shownMindMap(MindMapShown.Available, MindMapLocal(limit = Limit.Reached(LimitTier.Free, LimitPeriod.Day))),
        )
    }

    @Test
    fun otherwiseTheReadsSayWhereTheMapStands() {
        assertEquals(MindMapShown.Failed, shownMindMap(MindMapShown.Failed, null))
        assertEquals(MindMapShown.Available, shownMindMap(MindMapShown.Available, MindMapLocal(pending = true)))
    }

    @Test
    fun aSavedPictureIsNamedForItsChapterInPlainLetters() {
        assertEquals("ondas-e-som.webp", mindMapFileName("Ondas e Som!"))
        assertEquals("funcoes-e-graficos-1.webp", mindMapFileName("Funções e Gráficos 1"))
        assertEquals("mind-map.webp", mindMapFileName("…"))
    }
}
