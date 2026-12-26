package com.zoonk.schools.student.signing

import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.ui.richtext.RichBlock
import com.zoonk.android.ui.richtext.SegmentKind
import com.zoonk.android.ui.richtext.parseRichBlocks
import com.zoonk.schools.api.models.SignedQuestions

/** What's sent to a translator, as the web's `signed-words.ts` writes it: words of ours, from the data and never from the screen. */

private val MARKS =
    listOf(
        Regex("""\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}""") to "$1/$2",
        Regex("""\\(?:times|cdot)(?![a-zA-Z])""") to " x ",
        Regex("""\\div(?![a-zA-Z])""") to " ÷ ",
        Regex("""\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}""") to "$1",
        Regex("""\\(?:left|right|,|;|!|quad)""") to " ",
        Regex("""[{}]|\\(?=[%$ ])""") to "",
    )

/**
 * A formula as digits. The translator signs "1/4" as a fraction and "um quarto" as a bedroom, so it never gets the words a screen
 * reader would say.
 */
private fun writeFormula(latex: String): String =
    MARKS.fold(latex) { text, (from, to) -> text.replace(from, to) }.replace(Regex("\\s+"), " ").trim()

private fun toPlain(text: String): String =
    parseRichBlocks(text)
        .flatMap { block ->
            when (block) {
                is RichBlock.Paragraph -> block.lines
                is RichBlock.ListBlock -> block.items
                else -> emptyList()
            }
        }.joinToString("\n") { line ->
            line.joinToString("") {
                if (it.kind == SegmentKind.Math || it.kind == SegmentKind.DisplayMath) writeFormula(it.text) else it.text
            }
        }

private fun join(parts: List<String?>): String? =
    parts
        .filterNotNull()
        .map(::toPlain)
        .filter(String::isNotEmpty)
        .joinToString("\n")
        .ifEmpty { null }

/** A question as it's asked, with its choices. */
internal fun signedWords(question: Question): String? = join(listOf(question.context, question.question) + question.options.orEmpty())

/** Null for one its teacher wrote: its words go nowhere. */
internal fun SignedQuestions?.wordsOf(question: Question?): String? =
    question?.takeIf { it.itemId in this?.questionIds.orEmpty() }?.let(::signedWords)

/** What a step of a lesson says. */
internal fun signedWords(step: StepContent): String? =
    when (step) {
        is StepContent.Check -> step.content.run { join(listOf(context, question) + options.map { it.text }) }
        is StepContent.TypedAnswer -> join(listOf(step.content.context, step.content.question))
        is StepContent.Explanation -> join(listOf(step.content.title, step.content.text))
        is StepContent.Fact -> join(listOf(step.content.text))
        is StepContent.Guess -> step.content.run { join(listOf(question) + options.map { it.text }) }
        is StepContent.Summary -> join(step.content.ideas.map { it.text })
        is StepContent.WorkedExample -> join(listOf(step.content.title, step.content.problem))
        is StepContent.Activity -> join(listOf(step.frame.prompt))
        is StepContent.SpokenAnswer -> join(listOf(step.content.prompt))
        is StepContent.Language, is StepContent.Map, is StepContent.Unsupported -> null
    }

private val TOPS =
    mapOf(
        "cinco" to 5,
        "dez" to 10,
        "dois" to 2,
        "nove" to 9,
        "oito" to 8,
        "onze" to 11,
        "quatro" to 4,
        "seis" to 6,
        "sete" to 7,
        "três" to 3,
        "um" to 1,
    )

private val PARTS =
    mapOf(
        "centésimo" to 100,
        "décimo" to 10,
        "meio" to 2,
        "milésimo" to 1000,
        "nono" to 9,
        "oitavo" to 8,
        "quarto" to 4,
        "quinto" to 5,
        "sexto" to 6,
        "sétimo" to 7,
        "terço" to 3,
    )

private val WRITTEN =
    Regex("(?<!\\p{L})(${TOPS.keys.joinToString("|")}) +(${PARTS.keys.joinToString("|")})(s?)(?!\\p{L})", RegexOption.IGNORE_CASE)

/**
 * "Dois terços" as "2/3", only for mathematics: Brazil's translator signs "um quarto" as a bedroom. Said of one it's singular and
 * of more it's plural, so "um quartos" is nobody's fraction and stays.
 */
internal fun writeFractions(words: String): String =
    WRITTEN.replace(words) { said ->
        val (top, part, many) = said.destructured
        val above = TOPS[top.lowercase()]
        val below = PARTS[part.lowercase()]
        if (above != null && below != null && (above == 1) == many.isEmpty()) "$above/$below" else said.value
    }
