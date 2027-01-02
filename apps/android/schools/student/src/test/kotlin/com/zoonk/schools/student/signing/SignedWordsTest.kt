package com.zoonk.schools.student.signing

import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class SignedWordsTest {
    /** The web's own cases, in `signed-words.test.ts` and `written-fractions.test.ts`. */
    @Test
    fun `a fraction is sent as digits, and a bedroom stays a bedroom`() {
        val question =
            Question(
                itemId = "q",
                format = QuestionFormat.MultipleChoice,
                context = "Ana comeu **metade**.",
                question = "Quanto é \$\\frac{1}{4} \\times 2\$?",
                options = listOf("\$\\frac{1}{2}\$", "2"),
            )
        assertEquals("Ana comeu metade.\nQuanto é 1/4 x 2?\n1/2\n2", signedWords(question))
        assertEquals("Comi 2/3 da pizza no quarto.", writeFractions("Comi dois terços da pizza no quarto."))
        assertEquals("um quartos", writeFractions("um quartos"))
    }

    /** What keeps somebody else's program from reading about a child is one page, the same on the web and here. */
    @Test
    fun `the translator's page is the web's`() {
        val source = File(checkNotNull(System.getProperty("zoonk.translatorPage"))).readText()
        val values =
            Regex("""const (VLIBRAS|VLIBRAS_FILES) = "([^"]+)"""").findAll(source).associate {
                it.groupValues[1] to
                    it.groupValues[2]
            }
        val listed = source.substringAfter("const VLIBRAS_RULES = [").substringBefore("].join")
        val rules = Regex(""""([^"]*)"|`([^`]*)`""").findAll(listed).joinToString("; ") { it.groupValues[1] + it.groupValues[2] }
        val filled = { text: String -> values.entries.fold(text) { filled, (name, value) -> filled.replace("\${$name}", value) } }
        val page = source.substringAfter("const VLIBRAS_PAGE = `").substringBefore("`;").replace("\${VLIBRAS_RULES}", rules)
        assertEquals(filled(page), File("src/main/assets/signing/vlibras.html").readText().trimEnd())
    }
}
