package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.time.Instant
import kotlin.time.toJavaInstant

/** How Plus stands: active quietly in ink, ending or unpaid in amber, which asks for a look. */
internal enum class PlusState { Active, Ending, Unpaid }

/** Whether the date is a renewal, Plus's end, or the last day of a Plus nobody pays for. */
internal enum class PlanDateKind { Renews, Ends, Until }

internal data class PlanDate(
    val kind: PlanDateKind,
    val moment: Instant,
)

@Composable
internal fun PlusCard(
    state: PlusState,
    date: PlanDate?,
) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            NameRow(state)
            date?.let { PlanDateReadout(it) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NameRow(state: PlusState) {
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(stringResource(R.string.subscription_plus), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        PlanStatus(state)
    }
}

@Composable
internal fun PlanStatus(state: PlusState) {
    val (icon, label) =
        when (state) {
            PlusState.Active -> R.drawable.ic_check_circle to R.string.subscription_active
            PlusState.Ending -> R.drawable.ic_pause_circle to R.string.subscription_ending
            PlusState.Unpaid -> R.drawable.ic_error to R.string.subscription_payment_failed
        }
    val tint = if (state == PlusState.Active) MaterialTheme.colorScheme.onSurface else MaterialTheme.zoonk.warningText

    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(18.dp), tint = tint)
        val spoken = if (state == PlusState.Unpaid) stringResource(R.string.subscription_renewal_failed) else null
        Text(
            stringResource(label),
            if (spoken == null) Modifier else Modifier.clearAndSetSemantics { text = AnnotatedString(spoken) },
            color = tint,
            style = MaterialTheme.typography.labelLarge,
        )
    }
}

/** Main's `PlanDateReadout`: "renews Nov 27 2027" with the day big; TalkBack hears the plan's sentence. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PlanDateReadout(date: PlanDate) {
    val locale = currentLocale()
    val clock = LocalClock.current
    val zone = clock.zone
    val day =
        date.moment
            .toJavaInstant()
            .atZone(zone)
            .toLocalDate()
    val daysLeft =
        ChronoUnit.DAYS
            .between(clock.instant().atZone(zone).toLocalDate(), day)
            .coerceAtLeast(0)
            .toInt()
    val whole = formatMomentDay(date.moment, locale, zone, style = DateStyle.Short)
    val sentence =
        stringResource(
            when (date.kind) {
                PlanDateKind.Renews -> R.string.subscription_renews_on
                PlanDateKind.Ends -> R.string.subscription_ends_on
                PlanDateKind.Until -> R.string.subscription_period_ends_on
            },
            whole,
        )
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    FlowRow(
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = sentence },
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(4.dp),
        itemVerticalAlignment = Alignment.Bottom,
    ) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Text(
                stringResource(
                    if (date.kind ==
                        PlanDateKind.Renews
                    ) {
                        R.string.subscription_date_renews
                    } else {
                        R.string.subscription_date_until
                    },
                ),
                Modifier.alignByBaseline(),
                color = muted,
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.Medium,
            )
            val yearStyle = MaterialTheme.typography.titleLarge
            Text(
                buildAnnotatedString {
                    append(formatMomentDay(date.moment, locale, zone, style = DateStyle.DayNoYear))
                    withStyle(SpanStyle(fontSize = yearStyle.fontSize, color = muted, fontWeight = FontWeight.Medium)) {
                        append(" ")
                        append(DateTimeFormatter.ofPattern("y", locale).format(day))
                    }
                },
                Modifier.alignByBaseline(),
                style = MaterialTheme.typography.displayMedium.withTabularFigures(),
                fontWeight = FontWeight.SemiBold,
            )
        }
        if (date.kind != PlanDateKind.Renews) {
            Text(
                pluralStringResource(R.plurals.subscription_days_left, daysLeft, daysLeft),
                color = muted,
                style = MaterialTheme.zoonkType.data,
            )
        }
    }
}

/** Main's "What's included": Plus's benefits behind one row, so the card leads with the date. */
@Composable
internal fun PlusIncludedRow() {
    SheetRow(
        R.drawable.ic_checklist,
        stringResource(R.string.subscription_whats_included),
        trailing = { Text(PLUS_BENEFITS.size.toString(), style = MaterialTheme.zoonkType.data) },
    ) { PlusBenefits(Modifier.padding(horizontal = 16.dp)) }
}
