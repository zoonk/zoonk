package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.spreadFold

/**
 * The set's screen between its header and its bar: a [name], a drawing under it, or [isBeside] it where it's tall, and a strip.
 * It never scrolls while both hands are busy, so the drawing takes what room the rest leaves. A phone on its side and a book's
 * two pages have the drawing in one half and the rest in the other.
 */
@Composable
internal fun PlayStageLayout(
    name: String,
    /** Set while the part keeps time, which starts on a count. */
    timeline: PlayTimeline?,
    modifier: Modifier = Modifier,
    isBeside: Boolean = false,
    /** Told whether the room is tight, to keep written music low. */
    strip: (@Composable (isTight: Boolean) -> Unit)? = null,
    drawing: @Composable (Modifier) -> Unit,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(modifier.fillMaxSize().onPageSpan { span = it }, contentAlignment = Alignment.TopCenter) {
        val fold = spreadFold(maxWidth, span)
        val margin = pageMargin()
        val height = maxHeight - STAGE_PADDING * 2
        val gap = (height * GAP_SHARE).coerceIn(12.dp, 32.dp)
        val nameGap = (height * NAME_GAP_SHARE).coerceIn(16.dp, 48.dp)
        val isTight = maxHeight < TIGHT_STAGE
        val isShort = maxHeight < SHORT_STAGE && maxWidth > maxHeight

        if (fold != null || isShort) {
            val half = fold?.start ?: (maxWidth / 2)
            val page = Modifier.fillMaxHeight().padding(horizontal = margin, vertical = if (isShort) 8.dp else STAGE_PADDING)

            Row(Modifier.fillMaxSize()) {
                Column(page.width(half - margin * 2), verticalArrangement = Arrangement.spacedBy(gap)) {
                    BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        CountedName(name, timeline, min(height * SIDE_NAME_SHARE, maxHeight), maxWidth)
                    }
                    strip?.invoke(isTight)
                }
                if (fold != null) Spacer(Modifier.width(fold.end - fold.start))
                Box(page.weight(1f), contentAlignment = Alignment.Center) { drawing(Modifier) }
            }
            return@BoxWithConstraints
        }

        val width = min(maxWidth, WIDEST_STAGE) - margin * 2

        Column(
            Modifier.widthIn(max = WIDEST_STAGE).fillMaxSize().padding(horizontal = margin, vertical = STAGE_PADDING),
            verticalArrangement = Arrangement.spacedBy(gap),
        ) {
            if (isBeside) {
                Row(Modifier.weight(1f).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        CountedName(
                            name,
                            timeline,
                            height * NAME_SHARE,
                            width / 2,
                        )
                    }
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { drawing(Modifier) }
                }
            } else {
                Column(
                    Modifier.weight(1f).fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(nameGap, Alignment.CenterVertically),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    CountedName(name, timeline, height * NAME_SHARE, width)
                    drawing(Modifier.weight(1f, fill = false))
                }
            }
            strip?.invoke(isTight)
        }
    }
}

/** The one thing to read from across the table, as large as its room allows whatever the learner's text size. */
@Composable
internal fun StepName(
    name: String,
    height: Dp,
    width: Dp,
    modifier: Modifier = Modifier,
) {
    val size = min(min(height, LARGEST_NAME), width / (maxOf(2, name.length) * LETTER_WIDTH))
    val fontSize = with(LocalDensity.current) { size.toSp() }

    Text(
        name,
        modifier.clearAndSetSemantics {},
        maxLines = 1,
        softWrap = false,
        style = MaterialTheme.typography.displayLarge.copy(fontSize = fontSize, lineHeight = fontSize, fontWeight = FontWeight.SemiBold),
    )
}

/** A letter's width in this face, for a long name to fit its line. */
private const val LETTER_WIDTH = 0.68f
private const val GAP_SHARE = 0.04f

/** The count's lights sit in it. */
private const val NAME_GAP_SHARE = 0.05f
private const val NAME_SHARE = 0.2f
private const val SIDE_NAME_SHARE = 0.38f
private val LARGEST_NAME = 176.dp
private val SHORT_STAGE = 380.dp
private val TIGHT_STAGE = 540.dp
private val STAGE_PADDING = 16.dp
private val WIDEST_STAGE = 896.dp
