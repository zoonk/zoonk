package com.zoonk.schools.data

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.MarkCellValue
import com.zoonk.schools.api.models.MarkScale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Locale

class MarksTest {
    private fun scale(json: String) = ApiJson.decodeFromString(MarkScale.serializer(), json)

    private val tenths = scale("""{"key":"ten","kind":"number","better":"higher","min":0,"max":10,"step":0.5,"rounding":"nearest"}""")
    private val letters =
        scale(
            """{"key":"hundred","kind":"number","better":"higher","min":0,"max":100,"step":1,"rounding":"nearest",
            "bands":[{"from":90,"label":"A"},{"from":80,"label":"B"},{"from":0,"label":"F"}]}""",
        )
    private val lowIsBest =
        scale(
            """{"key":"six","kind":"number","better":"lower","min":1,"max":6,"step":1,"resultStep":0.1,"rounding":"nearest",
            "bands":[{"from":1.5,"label":"sehr gut"},{"from":2.5,"label":"gut"}]}""",
        )
    private val words =
        scale(
            """{"key":"words","kind":"levels","levels":[
            {"key":"starting","label":{"en":"Starting","pt":"Começando"},"value":1},
            {"key":"there","label":{"en":"There"},"value":2}]}""",
        )

    @Test
    fun `a mark reads as its place writes it, in the reader's own numbers`() {
        assertEquals(ShownMark("7,5", null), tenths.show(7.5, Locale.forLanguageTag("pt")))
        assertEquals("86 B", letters.show(86.0, Locale.US)?.text)
        assertEquals(ShownMark("2,3", "gut"), lowIsBest.show(2.3, Locale.GERMANY))
        assertEquals(ShownMark(null, "Começando"), words.show(MarkCellValue.StringValue("starting"), Locale.forLanguageTag("pt")))
        assertEquals(ShownMark(null, "There"), words.show(2.0, Locale.forLanguageTag("pt")))
        assertNull(scale("""{"key":"said","kind":"comment"}""").show(1.0, Locale.US))
    }

    @Test
    fun `the best mark fills the line, also where the lowest number is the best`() {
        assertEquals(1f, lowIsBest.share(1.0)!!, 0f)
        assertEquals(0f, lowIsBest.share(6.0)!!, 0f)
        assertEquals(0.75f, tenths.share(7.5)!!, 0f)
        assertEquals(1f, words.share(2.0)!!, 0f)
    }
}
