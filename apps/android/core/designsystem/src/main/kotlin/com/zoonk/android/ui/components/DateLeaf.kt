package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.zoonk.android.feature.plan.isInAnotherYear
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.time.LocalDate
import java.time.format.TextStyle as DateTextStyle

/** [Page] is the leaf a screen leads with; [Row] sits in a row or beside others. */
enum class DateLeafSize(
    internal val width: Dp,
    internal val corner: Dp,
    internal val day: TextUnit,
    internal val label: TextUnit,
    internal val band: Dp,
    internal val dayPad: Dp,
    internal val bottom: Dp,
) {
    Page(width = 96.dp, corner = 16.dp, day = 44.sp, label = 12.sp, band = 6.dp, dayPad = 6.dp, bottom = 10.dp),
    Row(width = 56.dp, corner = 12.dp, day = 20.sp, label = 10.sp, band = 4.dp, dayPad = 4.dp, bottom = 6.dp),
}

/**
 * Main's `DateLeaf`: a date a learner plans around, drawn as a calendar's leaf, the month on top,
 * the day large and the weekday under. [soon] rings it in amber, for the day before. TalkBack reads
 * the date in full.
 */
@Composable
fun DateLeaf(
    date: LocalDate,
    modifier: Modifier = Modifier,
    size: DateLeafSize = DateLeafSize.Row,
    soon: Boolean = false,
    today: LocalDate? = null,
) {
    val locale = currentLocale()
    val shape = RoundedCornerShape(size.corner)
    val warning = MaterialTheme.zoonk.warning
    val spoken = formatDate(date, locale, DateStyle.WeekdayDayYear)
    val month =
        date.month
            .getDisplayName(DateTextStyle.SHORT_STANDALONE, locale)
            .uppercase(locale)
            .trimEnd('.')
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    Column(
        modifier
            .width(size.width)
            .then(if (soon) Modifier.border(RING, warning.copy(alpha = RING_ALPHA), RoundedCornerShape(size.corner + RING)) else Modifier)
            .padding(if (soon) RING else 0.dp)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, if (soon) warning else MaterialTheme.colorScheme.outlineVariant, shape)
            .clearAndSetSemantics { contentDescription = spoken },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val bandInk = if (soon) MaterialTheme.zoonk.warningText else muted
        val bandStyle = MaterialTheme.zoonkType.data.copy(fontSize = size.label, letterSpacing = MONTH_TRACKING, lineHeight = size.label)
        Column(
            Modifier
                .fillMaxWidth()
                .background(if (soon) warning.copy(alpha = BAND_SOON) else MaterialTheme.colorScheme.surfaceContainerHigh)
                .padding(vertical = size.band),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(month, color = bandInk, style = bandStyle, textAlign = TextAlign.Center, maxLines = 1)
            if (today != null && isInAnotherYear(date, today)) {
                Text(formatNumber(date.year.toDouble(), locale, grouping = false), color = bandInk, style = bandStyle, maxLines = 1)
            }
        }
        Text(
            formatNumber(date.dayOfMonth.toDouble(), locale),
            Modifier.padding(vertical = size.dayPad),
            style =
                TextStyle(
                    fontSize = size.day,
                    lineHeight = size.day,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = if (size == DateLeafSize.Page) PAGE_TRACKING else ROW_TRACKING,
                ).withTabularFigures(),
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
        )
        Text(
            weekdayNames(locale).short[date.dayOfWeek].orEmpty(),
            Modifier.padding(bottom = size.bottom),
            color = muted,
            style = MaterialTheme.typography.bodySmall.copy(fontSize = size.label, lineHeight = size.label),
            maxLines = 1,
        )
    }
}

private val RING = 3.dp
private const val RING_ALPHA = 0.25f
private const val BAND_SOON = 0.15f
private val MONTH_TRACKING = 0.06.em
private val PAGE_TRACKING = (-0.03).em
private val ROW_TRACKING = (-0.02).em
