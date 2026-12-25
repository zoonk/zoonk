package com.zoonk.android.feature.mindmaps

import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import org.junit.Assert.assertEquals
import org.junit.Test
import java.text.Normalizer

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
    fun aSavedPictureIsNamedForItsChapterAsItsLanguageSpellsIt() {
        assertEquals("ondas-e-som.png", mindMapFileName("Ondas e Som!"))
        assertEquals("funções-e-gráficos-1.png", mindMapFileName("Funções e Gráficos 1"))
        assertEquals("がん遺伝子.png", mindMapFileName("がん遺伝子"))
        assertEquals("हिन्दी.png", mindMapFileName("हिन्दी"))
        assertEquals("한국어.png", mindMapFileName(Normalizer.normalize("한국어", Normalizer.Form.NFD)))
        assertEquals("українська-мова.png", mindMapFileName("Українська мова"))
        assertEquals("mind-map.png", mindMapFileName("…"))
    }
}
