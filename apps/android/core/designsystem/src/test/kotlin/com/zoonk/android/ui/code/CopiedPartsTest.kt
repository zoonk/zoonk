package com.zoonk.android.ui.code

import org.junit.Assert.assertEquals
import org.junit.Test

class CopiedPartsTest {
    private val code =
        """
        import { connection } from "next/server";

        export default async function Home() {
          const items = await getItems();
          const open = "{";
          return items;
        }
        """.trimIndent()

    private fun copies(vararg marked: IntRange) = listCopiedParts(highlightCode(code, "ts"), marked.toList())

    @Test
    fun linesThatStandByThemselvesAreCopiedAndNeverHalfAFunction() {
        assertEquals(listOf(1, 4), copies(1..1, 3..4, 4..5).map { it.from })
        assertEquals(listOf(3), copies(3..7).map { it.from })
        assertEquals(code.lines().subList(3, 5).joinToString("\n"), copies(4..5).single().code)
    }

    @Test
    fun aFileThatsAllMarkedIsLeftToItsOwnButton() {
        assertEquals(emptyList<CopiedPart>(), copies(1..7))
    }

    @Test
    fun wordsUnderANameAreForThatFieldAndUnderAFilesNameAreThatFile() {
        assertEquals(true, isForField("text", "Prompt"))
        assertEquals(false, isForField("text", "robots.txt"))
        assertEquals(false, isForField("text", null))
        assertEquals(false, isForField("ts", "Prompt"))
    }
}
