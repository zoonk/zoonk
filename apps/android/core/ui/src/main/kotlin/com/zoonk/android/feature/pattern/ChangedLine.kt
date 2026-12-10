package com.zoonk.android.feature.pattern

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.richtext.drawWordBox
import com.zoonk.android.ui.richtext.inLanguage
import com.zoonk.android.ui.richtext.withWordBoxRoom
import com.zoonk.android.ui.theme.zoonk

/**
 * A wrong sentence or its fix, with the words that differ marked in a rounded band: struck on the wrong line, tinted
 * on the right one.
 * [lead] introduces the line to a screen reader, since the ✕ and ✓ are drawn. A sentence in [language] reads in its own
 * direction and keeps the column's start edge. [small] sets it in a page list's row.
 */
@Composable
fun ChangedLine(
    parts: ChangedWords,
    right: Boolean,
    lead: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    language: String? = null,
    small: Boolean = false,
) {
    val mark = if (right) MaterialTheme.colorScheme.tertiary else MaterialTheme.zoonk.destructive
    val ink = if (right) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.error
    val words = parts.changed.trimEnd()
    val changed = parts.before.length to parts.before.length + words.length
    val line =
        remember(parts, language, ink, right) {
            val written =
                buildAnnotatedString {
                    withStyle(SpanStyle(localeList = language?.let(::LocaleList))) {
                        append(parts.before)
                        withStyle(
                            SpanStyle(color = ink, textDecoration = if (right) null else TextDecoration.LineThrough),
                        ) { append(words) }
                        append(parts.changed.substring(words.length))
                        append(parts.after)
                    }
                }
            if (words.isEmpty()) written else withWordBoxRoom(written, listOf(changed))
        }
    val band = mark.copy(alpha = CHANGED_TINT)
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    // The mark sits on the first line, centered in its height at any size.
    val markTop = with(LocalDensity.current) { ((style.lineHeight.toDp() - MARK) / 2).coerceAtLeast(0.dp) }

    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(if (small) 8.dp else 12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(
            painterResource(if (right) R.drawable.ic_check else R.drawable.ic_close),
            contentDescription = lead,
            modifier = Modifier.padding(top = markTop).size(MARK),
            tint = mark,
        )
        Text(
            line,
            Modifier.drawBehind {
                val laid = layout ?: return@drawBehind
                if (words.isNotEmpty()) drawWordBox(laid, changed.first, changed.second, band)
            },
            style = inLanguage(style, language),
            onTextLayout = { layout = it },
        )
    }
}

private const val CHANGED_TINT = 0.12f
private val MARK = 16.dp
