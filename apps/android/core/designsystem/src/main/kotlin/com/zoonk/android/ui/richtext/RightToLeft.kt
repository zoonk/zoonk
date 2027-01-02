package com.zoonk.android.ui.richtext

import android.text.TextUtils
import android.view.View
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import java.util.Locale

fun isRightToLeft(language: String): Boolean =
    TextUtils.getLayoutDirectionFromLocale(Locale.forLanguageTag(language)) == View.LAYOUT_DIRECTION_RTL

/** A line known to be in [language], which can hold a name in another script. */
fun isolateIn(
    language: String,
    text: String,
): String = if (isRightToLeft(language)) "$ISOLATE$text$END_ISOLATE" else text

private const val ISOLATE = "\u2067"
private const val END_ISOLATE = "\u2069"

private const val RTL = "[\\u0590-\\u08FF\\uFB1D-\\uFDFF\\uFE70-\\uFEFC]"
private const val MARK = "[^\\p{L}\\p{Cc}\\p{Pi}\\p{Pf}\\p{Ps}\\p{Pe}\"'\\uFFFC]"
private const val IN_BRACKETS = "\\($MARK*$RTL(?:$MARK|$RTL)*\\)"

/** Hebrew writes a quote mark inside an acronym (צה"ל). */
private const val IN_WORD_QUOTE = "(?<=$RTL)[\"'](?=$RTL)"

private val PHRASE = Regex("$RTL(?:$MARK*(?:$RTL|$IN_BRACKETS)|$IN_WORD_QUOTE)*")
private val MARKS_BEFORE = Regex("(^|[\\p{Pi}\\p{Pf}\\p{Ps}\"'])((?!\\s)$MARK+)$")
private val MARKS_AFTER = Regex("^($MARK+)(?<!\\s)($|[\\p{Pi}\\p{Pf}\\p{Pe}\"'])")
private val LINE = Regex("[^\\n]+")
private val HAS_RTL = Regex(RTL)
private val OTHER_LETTER = Regex("(?!$RTL)\\p{L}")
private val WITHOUT_EDGE_MARKS = Regex("$RTL(?:.*$RTL)?")

/** The marks beside a phrase are its own only when a quote, a bracket or a style closes around them. */
private fun phrases(
    line: String,
    edges: List<Int>,
): List<IntRange> =
    PHRASE
        .findAll(line)
        .map { phrase ->
            val start = phrase.range.first
            val end = phrase.range.last + 1
            val from = edges.lastOrNull { it <= start }
            val to = edges.firstOrNull { it >= end }
            val before = MARKS_BEFORE.find(line.substring((from ?: 0).coerceAtLeast(0), start))?.groupValues
            val after = MARKS_AFTER.find(line.substring(end, (to ?: line.length).coerceAtMost(line.length)))?.groupValues
            val opens = before != null && (before[1].isNotEmpty() || (from ?: -1) >= 0)
            val closes = after != null && (after[2].isNotEmpty() || (to ?: Int.MAX_VALUE) <= line.length)
            start - (if (opens) before[2].length else 0) until end + (if (closes) after[1].length else 0)
        }.toList()

private fun lineSpans(
    line: String,
    edges: List<Int>,
): List<IntRange> =
    when {
        !HAS_RTL.containsMatchIn(line) -> emptyList()
        OTHER_LETTER.containsMatchIn(line) -> phrases(line, edges)
        WITHOUT_EDGE_MARKS.matches(line) -> emptyList()
        else -> listOf(line.indices)
    }

/** Where [isolateRightToLeft] puts its marks; [edges] is where a style, such as bold or inline code, starts or ends, sorted. */
private fun marksToInsert(
    text: String,
    edges: List<Int>,
): List<Pair<Int, String>> =
    LINE
        .findAll(text)
        .flatMap { line ->
            val offset = line.range.first
            lineSpans(line.value, edges.map { it - offset }).flatMap {
                listOf(it.first + offset to ISOLATE, it.last + 1 + offset to END_ISOLATE)
            }
        }.toList()

/**
 * Main's `isolateRightToLeft`: a Hebrew, Arabic, Persian, Urdu or Pashto phrase keeps its own marks on the side it reads them on,
 * alone or quoted inside a sentence in another language.
 */
fun isolateRightToLeft(text: String): String = isolateRightToLeft(AnnotatedString(text)).text

fun isolateRightToLeft(text: AnnotatedString): AnnotatedString {
    if (!HAS_RTL.containsMatchIn(text.text)) return text
    val styled = text.spanStyles + text.getStringAnnotations(0, text.length)
    val edges = styled.flatMap { listOf(it.start, it.end) }.distinct().sorted()
    val marks = marksToInsert(text.text, edges)
    if (marks.isEmpty()) return text

    val drawn = StringBuilder(text.text)
    marks.asReversed().forEach { (at, mark) -> drawn.insert(at, mark) }

    // A style keeps its own characters and takes a mark only from inside it.
    fun start(index: Int) = index + marks.count { (at, _) -> at <= index }

    fun end(index: Int) = index + marks.count { (at, _) -> at < index }
    return AnnotatedString
        .Builder(drawn.toString())
        .apply {
            text.spanStyles.forEach { addStyle(it.item, start(it.start), end(it.end)) }
            text.paragraphStyles.forEach { addStyle(it.item, start(it.start), end(it.end)) }
            text.getStringAnnotations(0, text.length).forEach { addStringAnnotation(it.tag, it.item, start(it.start), end(it.end)) }
            text.getLinkAnnotations(0, text.length).forEach {
                when (val link = it.item) {
                    is LinkAnnotation.Clickable -> addLink(link, start(it.start), end(it.end))
                    is LinkAnnotation.Url -> addLink(link, start(it.start), end(it.end))
                }
            }
        }.toAnnotatedString()
}
