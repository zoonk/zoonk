package com.zoonk.android.feature.language

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DOT_SHARE
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.zoonk

/** An open circle until it's earned, then a check; decorative: its line says what the learner can do. */
@Composable
fun CanDoMark(
    done: Boolean,
    modifier: Modifier = Modifier,
) {
    val ring = MaterialTheme.colorScheme.onSurface.copy(alpha = RING_ALPHA)

    Box(modifier.size(markSize()), contentAlignment = Alignment.Center) {
        if (done) {
            DoneMark()
        } else {
            Canvas(Modifier.size(RING_SIZE * glyphScale())) {
                val width = RING.toPx()
                drawCircle(ring, (size.minDimension - width) / 2, style = Stroke(width))
            }
        }
    }
}

@Composable
fun PatternRow(
    typos: Boolean,
    title: String,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(if (typos) R.string.language_pattern_typos else R.string.language_pattern_noticed)) },
        modifier = modifier,
        onClick = onOpen,
        supporting = listRowDescription(if (typos) stringResource(R.string.language_pattern_typos_description) else title),
        leading = {
            Icon(
                painterResource(if (typos) R.drawable.ic_keyboard else R.drawable.ic_auto_awesome),
                contentDescription = null,
                modifier = Modifier.size(MARK),
                tint = if (typos) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.zoonk.warning,
            )
        },
    )
}

@Composable
fun PronunciationRow(
    count: Int,
    words: List<String>,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(pluralStringResource(R.plurals.language_say_again, count, count)) },
        modifier = modifier,
        onClick = onOpen,
        supporting = { Text(formatList(words, currentLocale()), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leading = { MarkIcon(R.drawable.ic_mic, size = MARK) },
    )
}

private val RING = 1.5.dp
private val RING_SIZE = 14.dp
private const val RING_ALPHA = 0.3f

/** Main's `ListRowIcon`: a row's symbol at 16dp. */
private val MARK = 16.dp
