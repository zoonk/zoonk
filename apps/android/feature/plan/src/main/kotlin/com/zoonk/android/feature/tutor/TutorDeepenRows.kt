package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.PlanDateWords
import com.zoonk.android.feature.plan.nearPlanDate
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlanChangeDeepen
import com.zoonk.api.models.PlanChangeDeepenDonorsInner
import com.zoonk.api.models.PlanChangeDeepenDonorsInnerEvidence.PlanChangeDeepenDonorsInnerEvidenceOneOf1Value
import com.zoonk.api.models.PlanChangeDeepenIncomingInner.PlanChangeDeepenIncomingInnerOneOf1Value
import com.zoonk.api.models.PlanChangeDeepenIncomingInner.PlanChangeDeepenIncomingInnerOneOf2Value
import com.zoonk.api.models.PlanChangeDeepenIncomingInner.PlanChangeDeepenIncomingInnerOneOf3Value
import com.zoonk.api.models.PlanChangeDeepenIncomingInner.PlanChangeDeepenIncomingInnerOneOfValue
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

private data class IncomingRow(
    val icon: Int,
    val spoken: Int,
    val title: String,
    val value: PlanDateWords,
)

@Composable
internal fun TutorDeepenRows(
    deepen: PlanChangeDeepen,
    sameLesson: Boolean,
) {
    val today = LocalDate.now()
    val writing =
        deepen.incoming
            .filterIsInstance<PlanChangeDeepenIncomingInnerOneOf2Value>()
            .groupingBy { it.value.day }
            .eachCount()

    val incoming =
        deepen.incoming.mapNotNull { incoming ->
            when (incoming) {
                is PlanChangeDeepenIncomingInnerOneOfValue -> {
                    IncomingRow(
                        R.drawable.ic_replay,
                        R.string.tutor_deepen_redo,
                        if (sameLesson || incoming.value.title == deepen.topic) {
                            stringResource(R.string.tutor_deepen_redo_here)
                        } else {
                            incoming.value.title
                        },
                        nearPlanDate(incoming.value.day.toJavaLocalDate(), today),
                    )
                }

                is PlanChangeDeepenIncomingInnerOneOf1Value -> {
                    IncomingRow(
                        R.drawable.ic_add_circle,
                        R.string.tutor_deepen_added,
                        incoming.value.title,
                        nearPlanDate(incoming.value.day.toJavaLocalDate(), today),
                    )
                }

                is PlanChangeDeepenIncomingInnerOneOf2Value,
                is PlanChangeDeepenIncomingInnerOneOf3Value,
                -> {
                    null
                }
            }
        }

    Column {
        incoming.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            DeepenRow(row.icon, row.spoken) {
                RowFacts(row.title, row.value, emphasized = row.icon == R.drawable.ic_replay)
            }
        }

        writing.toSortedMap().entries.forEachIndexed { index, (day, count) ->
            if (index > 0 || incoming.isNotEmpty()) HorizontalDivider()
            DeepenRow(R.drawable.ic_circle_dashed, R.string.tutor_deepen_written) {
                RowFacts(
                    pluralStringResource(R.plurals.tutor_deepen_new_lessons, count, count),
                    nearPlanDate(day.toJavaLocalDate(), today),
                    lead = stringResource(R.string.tutor_deepen_preparing),
                )
            }
        }

        if (deepen.donors.isNotEmpty()) {
            HorizontalDivider(Modifier.padding(top = 8.dp))
            deepen.donors.forEachIndexed { index, donor ->
                if (index > 0) HorizontalDivider()
                DonorRow(donor)
            }
        }
    }
}

@Composable
private fun DonorRow(donor: PlanChangeDeepenDonorsInner) {
    val strength = (donor.evidence as? PlanChangeDeepenDonorsInnerEvidenceOneOf1Value)?.value
    val lessons = donor.lessons.toInt()
    val title = pluralStringResource(R.plurals.tutor_deepen_donor, lessons, lessons, donor.area)

    DeepenRow(R.drawable.ic_do_not_disturb_on, R.string.tutor_deepen_left_out, quiet = true) {
        if (strength != null && strength.total > 0) {
            val locale = currentLocale()
            val correct =
                stringResource(
                    R.string.tutor_deepen_correct,
                    formatNumber(strength.correct.toDouble(), locale),
                    formatNumber(strength.total.toDouble(), locale),
                )
            RowFacts(title, PlanDateWords(correct, correct, date = true))
            Meter(
                share = strength.correct.toFloat() / strength.total,
                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.55f),
            )
        } else {
            RowFacts(title, stringResource(R.string.tutor_deepen_priority).let { PlanDateWords(it, it) })
        }
    }
}

@Composable
private fun DeepenRow(
    icon: Int,
    spoken: Int,
    quiet: Boolean = false,
    content: @Composable () -> Unit,
) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Icon(
            painterResource(icon),
            contentDescription = stringResource(spoken),
            modifier = Modifier.padding(top = 2.dp).size(markSize()),
            tint = if (quiet) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) { content() }
    }
}

@Composable
private fun RowFacts(
    title: String,
    value: PlanDateWords,
    emphasized: Boolean = false,
    lead: String? = null,
) {
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(
            title,
            Modifier.weight(1f).alignByBaseline(),
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (emphasized) FontWeight.Medium else null,
        )
        val dateFace = MaterialTheme.zoonkType.data.toSpanStyle()
        Text(
            buildAnnotatedString {
                val line = factsLine(lead, value.text)
                append(line)
                if (value.date && lead == null) addStyle(dateFace, line.length - value.text.length, line.length)
            },
            Modifier.alignByBaseline(),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
