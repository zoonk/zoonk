package com.zoonk.android.ui.testing

import androidx.annotation.PluralsRes
import androidx.annotation.StringRes
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import org.robolectric.RuntimeEnvironment

/**
 * A node whose text or description holds the app's [id] filled with [args], in the locale the test runs in. A null arg
 * stands for any text, for a date or a name the test doesn't fix, wherever the language puts it. Spaces don't count:
 * formatters and spoken numbers add their own.
 */
fun hasAppText(
    @StringRes id: Int,
    vararg args: Any?,
): SemanticsMatcher = holding(RuntimeEnvironment.getApplication().getString(id), args)

fun hasAppPlural(
    @PluralsRes id: Int,
    count: Int,
    vararg args: Any?,
): SemanticsMatcher = holding(RuntimeEnvironment.getApplication().resources.getQuantityString(id, count), args)

private val PLACEHOLDER = Regex("""%(?:(\d+)\$)?([sd%])""")

private fun holding(
    format: String,
    args: Array<out Any?>,
): SemanticsMatcher {
    var next = 0
    val pattern = StringBuilder()
    var end = 0

    PLACEHOLDER.findAll(format).forEach { match ->
        pattern.append(Regex.escape(spaced(format.substring(end, match.range.first))))
        end = match.range.last + 1
        val (position, conversion) = match.destructured

        if (conversion == "%") {
            pattern.append("%")
            return@forEach
        }

        val arg = args.getOrNull(position.toIntOrNull()?.minus(1) ?: next++)
        val filled = arg?.let { String.format(appLocale(), "%$conversion", it) }
        pattern.append(filled?.let { Regex.escape(spaced(it)) } ?: ".+")
    }

    pattern.append(Regex.escape(spaced(format.substring(end))))
    val regex = Regex(pattern.toString())

    return SemanticsMatcher("text like $regex") { node ->
        val texts =
            node.config
                .getOrNull(SemanticsProperties.Text)
                .orEmpty()
                .map { it.text }
        val descriptions = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
        (texts + descriptions).any { regex.containsMatchIn(spaced(it)) }
    }
}

private fun spaced(text: String): String = text.filterNot(Char::isWhitespace)
