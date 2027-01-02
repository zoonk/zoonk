package com.zoonk.android.ui.richtext

import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File

@RunWith(RobolectricTestRunner::class)
class RightToLeftTest {
    @Test
    fun keepsAPhrasesMarksOnItsOwnSideAsMainDoes() {
        val cases = Json.parseToJsonElement(File(requireNotNull(System.getProperty("zoonk.rightToLeftFixtures"))).readText())
        cases.jsonArray.map { it.jsonObject }.forEach { case ->
            val pieces = case.getValue("pieces").jsonArray.map { it.jsonObject }
            val text =
                buildAnnotatedString {
                    pieces.forEach {
                        val words = it.getValue("text").jsonPrimitive.content
                        if (it.getValue("apart").jsonPrimitive.boolean) {
                            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(words) }
                        } else {
                            append(words)
                        }
                    }
                }
            val drawn = case.getValue("drawn").jsonArray.joinToString("") { it.jsonPrimitive.content }
            assertEquals(drawn, isolateRightToLeft(text).text.replace('\u2067', '⟦').replace('\u2069', '⟧'))
        }
    }

    @Test
    fun readsALanguagesDirectionFromItsScript() {
        listOf("he", "arz", "fa", "ur", "pbt").forEach { assertEquals(it, true, isRightToLeft(it)) }
        listOf("en", "sr", "ja").forEach { assertEquals(it, false, isRightToLeft(it)) }
    }
}
