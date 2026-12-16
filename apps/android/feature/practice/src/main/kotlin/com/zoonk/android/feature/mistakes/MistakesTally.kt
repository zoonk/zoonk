package com.zoonk.android.feature.mistakes

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/** Main's `MistakesTally`: how many mistakes are left to fix, how many are fixed, and one cell a mistake under them. Once none are left, the fixed ones lead. */
@Composable
internal fun MistakesTally(
    open: Long,
    fixed: Long,
    modifier: Modifier = Modifier,
) {
    if (open + fixed == 0L) return
    val locale = currentLocale()
    val number = formatNumber(open.toDouble(), locale)
    val fixedNumber = formatNumber(fixed.toDouble(), locale)
    val fixedCount = pluralStringResource(R.plurals.mistakes_fixed_count, fixed.toInt(), fixedNumber)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Readout(
                if (open == 0L) fixedCount else stringResource(R.string.mistakes_to_fix_count, number),
                strong = if (open == 0L) fixedNumber else number,
                modifier = Modifier.padding(end = 12.dp),
                style = MaterialTheme.typography.displayLarge.copy(fontSize = TALLY_SIZE, lineHeight = TALLY_SIZE),
            )
            if (open > 0 && fixed > 0) {
                Text(
                    fixedCount,
                    Modifier.padding(bottom = 6.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
        MistakeCells(open, fixed)
    }
}

/** One cell a mistake, the fixed ones first: how far the notebook is from empty. Past [MOST_CELLS] they become one meter. */
@Composable
private fun MistakeCells(
    open: Long,
    fixed: Long,
) {
    val total = open + fixed
    val fixedTone = MaterialTheme.colorScheme.tertiary
    val openTone = MaterialTheme.zoonk.destructive

    if (total > MOST_CELLS) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(CELL_HEIGHT)
                .clip(CircleShape)
                .background(openTone),
        ) {
            Box(
                Modifier
                    .fillMaxWidth(fixed.toFloat() / total)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .background(fixedTone),
            )
        }
        return
    }

    Row(Modifier.fillMaxWidth().height(CELL_HEIGHT), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        repeat(total.toInt()) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .background(if (index < fixed) fixedTone else openTone),
            )
        }
    }
}

/** A topic's mistakes as dots, to fix or [fixed]; a long run says its count beside one dot. TalkBack hears the count. */
@Composable
internal fun MistakeDots(
    count: Int,
    fixed: Boolean,
) {
    val tone = if (fixed) MaterialTheme.colorScheme.tertiary else MaterialTheme.zoonk.destructive
    val number = formatNumber(count.toDouble(), currentLocale())

    if (count > MOST_DOTS) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Dot(tone)
            Text(number)
        }
        return
    }

    Row(
        Modifier.clearAndSetSemantics { contentDescription = number },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { repeat(count) { Dot(tone) } }
}

@Composable
private fun Dot(tone: Color) {
    Box(Modifier.size(DOT).clip(CircleShape).background(tone))
}

private const val MOST_CELLS = 24
private const val MOST_DOTS = 5
private val CELL_HEIGHT = 8.dp
private val DOT = 8.dp
private val TALLY_SIZE = 48.sp
