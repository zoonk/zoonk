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

/** [RTL] also holds vowel signs and digits, which [MARK] matches too: a letter alone keeps the two apart. */
private const val LETTER = "(?=\\p{L})$RTL"
private const val IN_BRACKETS = "\\((?=[^()]*$LETTER)(?:$MARK|$LETTER)*\\)"

/** Hebrew writes a quote mark inside an acronym (צה"ל). */
private const val IN_WORD_QUOTE = "(?<=$RTL)[\"'](?=$RTL)"

private val PHRASE = Regex("$LETTER(?:$MARK*(?:$LETTER|$IN_BRACKETS)|$IN_WORD_QUOTE)*$RTL*")

/** French sets a quote's own text off with a space. */
private val MARKS_BEFORE = Regex("(^|[\\p{Pi}\\p{Pf}\\p{Ps}\"']|«\\s+)((?!\\s)$MARK+)$")

/** A reading or a meaning right after a phrase closes it too. */
private val MARKS_AFTER = Regex("^($MARK+)(?<!\\s)($|[\\p{Pi}\\p{Pf}\\p{Pe}\"':]|\\s+[»(]|\\s*[–—=→])")
private val LINE = Regex("[^\\n]+")
private val HAS_RTL = Regex(RTL)
private val OTHER_LETTER = Regex("(?!$RTL)\\p{L}")
private val STARTS_RTL = Regex("^\\P{L}*$LETTER")

/** A word of another script that isn't a name or an acronym, such as Wi-Fi or iPhone. */
private val OTHER_WORD = Regex("(?<![\\p{L}\\p{M}])(?:(?!$RTL)[^\\P{L}\\p{Lu}]|\\p{M})+(?!\\p{L})")

/** Whether a line of an unknown language is all in a right-to-left one, names in other scripts aside. */
fun isRightToLeftText(line: String): Boolean =
    HAS_RTL.containsMatchIn(line) &&
        (!OTHER_LETTER.containsMatchIn(line) || (STARTS_RTL.containsMatchIn(line) && !OTHER_WORD.containsMatchIn(line)))

/** The marks beside a phrase are its own only when a quote, a bracket or a style closes around them. */
private fun phrases(
    line: String,
    edges: List<Int>,
): List<IntRange> {
    val phrases = PHRASE.findAll(line).map { it.range }.toList()

    return phrases.mapIndexed { index, phrase ->
        val start = phrase.first
        val end = phrase.last + 1
        val from = maxOf(edges.lastOrNull { it <= start } ?: 0, phrases.getOrNull(index - 1)?.let { it.last + 1 } ?: 0)
        val to = minOf(edges.firstOrNull { it >= end } ?: line.length, phrases.getOrNull(index + 1)?.first ?: line.length)
        val before = MARKS_BEFORE.find(line.substring(from, start))?.groupValues
        val after = MARKS_AFTER.find(line.substring(end, to))?.groupValues
        val opens = before != null && (before[1].isNotEmpty() || from in edges)
        val closes = after != null && (after[2].isNotEmpty() || to in edges)
        start - (if (opens) before[2].length else 0) until end + (if (closes) after[1].length else 0)
    }
}

private fun lineSpans(
    line: String,
    edges: List<Int>,
): List<IntRange> =
    when {
        !HAS_RTL.containsMatchIn(line) -> emptyList()
        isRightToLeftText(line) -> listOf(line.indices)
        else -> phrases(line, edges)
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
