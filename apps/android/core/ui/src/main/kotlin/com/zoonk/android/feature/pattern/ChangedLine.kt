package com.zoonk.android.feature.pattern

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.richtext.drawChip
import com.zoonk.android.ui.richtext.inLanguage
import com.zoonk.android.ui.richtext.withChipRoom
import com.zoonk.android.ui.theme.zoonk

/**
 * A wrong sentence or its fix, in medium weight, with the words that differ ([parts]) each in a rounded chip: struck on
 * the wrong line (Han and kana only tinted), tinted on the right one. [lead] introduces the line to a screen reader, since the ✕ and ✓ are drawn;
 * the mark grows with the text and sits level with the middle of the first line's capitals. A sentence in [language]
 * reads in its own direction and keeps the column's start edge. [small] sets it in a page list's row.
 */
@Composable
fun ChangedLine(
    parts: List<ChangedPart>,
    right: Boolean,
    lead: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    language: String? = null,
    small: Boolean = false,
) {
    val mark = if (right) MaterialTheme.colorScheme.tertiary else MaterialTheme.zoonk.destructive
    val ink = if (right) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.error
    val (line, runs) =
        remember(parts, language, ink, right) {
            val runs = mutableListOf<Pair<Int, Int>>()
            val written =
                buildAnnotatedString {
                    withStyle(SpanStyle(localeList = language?.let(::LocaleList))) {
                        parts.forEach { part ->
                            if (!part.changed) {
                                append(part.text)
                                return@forEach
                            }
                            val start = length
                            val struck = !right && !part.text.changesWhenStruck()
                            withStyle(SpanStyle(color = ink, textDecoration = if (struck) TextDecoration.LineThrough else null)) {
                                append(part.text)
                            }
                            runs += start to length
                        }
                    }
                }
            withChipRoom(written, runs) to runs
        }
    val band = mark.copy(alpha = CHANGED_TINT)
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val textStyle = inLanguage(style, language).copy(fontWeight = FontWeight.Medium)
    val density = LocalDensity.current
    val markSize = with(density) { (if (small) SMALL_MARK else MARK).toDp() }
    // Half the capitals' height, so the mark's middle sits on theirs.
    val halfCaps = with(density) { textStyle.fontSize.toPx() } * CAP_HEIGHT / 2

    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(if (small) 8.dp else 12.dp),
    ) {
        Icon(
            painterResource(if (right) R.drawable.ic_check else R.drawable.ic_close),
            contentDescription = lead,
            modifier = Modifier.alignBy { it.measuredHeight / 2 + halfCaps.toInt() }.size(markSize),
            tint = mark,
        )
        Text(
            line,
            Modifier.alignBy(FirstBaseline).drawBehind {
                val laid = layout ?: return@drawBehind
                runs.forEach { (start, end) -> drawChip(laid, start, end, band) }
            },
            style = textStyle,
            onTextLayout = { layout = it },
        )
    }
}

/** A line through a Han or kana character draws another one (了 struck reads as 子), so those are only tinted. */
private fun String.changesWhenStruck(): Boolean = codePoints().anyMatch { Character.UnicodeScript.of(it) in STRIKE_CHANGES_CHARACTER }

private val STRIKE_CHANGES_CHARACTER =
    setOf(Character.UnicodeScript.HAN, Character.UnicodeScript.HIRAGANA, Character.UnicodeScript.KATAKANA)

private const val CHANGED_TINT = 0.12f

/** Geist's cap height in ems. */
private const val CAP_HEIGHT = 0.71f

/** Main's `size-5` beside a lesson's line and `size-4` in a row, in sp so they grow with the text. */
private val MARK = 20.sp
private val SMALL_MARK = 16.sp
