package com.zoonk.android.feature.player.steps

import com.zoonk.android.ui.richtext.RichBlock
import com.zoonk.android.ui.richtext.parseRichBlocks
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TeachingMarksTest {
    private val text = "Da renda bruta saem R$ 330,00.\n\nSobram R$ 2.870,00.\n\nEsse valor se chama **renda líquida**, o que cai na conta."

    @Test
    fun splitsTheRawTextAroundItsExampleSentences() {
        val split = splitExample(text, "Sobram R$ 2.870,00.")

        assertEquals(ExampleSplit("Da renda bruta saem R$ 330,00.", "Sobram R$ 2.870,00.", text.substringAfter("2.870,00.").trim()), split)
        assertNull(splitExample(text, "Sobram R$ 2.900,00."))
    }

    @Test
    fun framesAnExampleInsideANumberedListAndTheListCountsOnAfterIt() {
        val steps = "Para somar frações:\n\n1. Ache o denominador comum.\n2. Some 1/4 + 2/4 = 3/4.\n3. Simplifique."
        val split = checkNotNull(splitExample(steps, "2. Some 1/4 + 2/4 = 3/4."))

        assertEquals(listOf(null, 1, 2, 3), split.parts.flatMap(::parseRichBlocks).map { (it as? RichBlock.ListBlock)?.start })
    }
}
