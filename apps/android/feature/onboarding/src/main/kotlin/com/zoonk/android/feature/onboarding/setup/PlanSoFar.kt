package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.levelTitle
import com.zoonk.android.feature.onboarding.levelWords
import com.zoonk.android.feature.onboarding.start.UnderstoodRows
import com.zoonk.android.feature.onboarding.start.facts
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.plan.CEFR_LEVELS
import com.zoonk.android.feature.plan.levelRangeFacts
import com.zoonk.android.feature.plan.levelTestName
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.ApiJson
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.LanguageLevelTestPreparingResult
import com.zoonk.api.models.PathGoal
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.time.LocalDate
import java.time.temporal.ChronoUnit

internal data class PlanFact(
    val label: String,
    val value: String,
    val count: String? = null,
    val note: String? = null,
)

@Composable
internal fun planFacts(
    goal: PathGoal,
    instrument: InstrumentChoice?,
): List<PlanFact> {
    val locale = currentLocale()
    val details = goal.details
    val dateLabel = stringResource(R.string.onboarding_row_exam_date)
    val today = LocalDate.now(goalZone(goal.timezone))
    val date =
        goal.examDate?.takeIf { goal.kind == PathGoal.Kind.EXAM }?.toJavaLocalDate()?.let { day ->
            val days =
                ChronoUnit.DAYS
                    .between(today, day)
                    .toInt()
                    .coerceAtLeast(0)
            PlanFact(
                label = dateLabel,
                value = formatDate(day, locale, DateStyle.Long),
                count = pluralStringResource(R.plurals.onboarding_days, days, days),
            )
        } ?: PlanFact(
            dateLabel,
            stringResource(R.string.onboarding_row_to_be_confirmed),
        ).takeIf { goal.kind == PathGoal.Kind.EXAM && details.answered("targetDate") }
    val resources = LocalResources.current
    val rows = remember(resources, locale, today) { UnderstoodRows(resources, locale, is24Hour = false, today = today) }
    val facts = goal.facts()

    return listOfNotNull(PlanFact(stringResource(R.string.onboarding_row_goal), goal.displayName), date) +
        (rows.languageRows(facts) + rows.detailRows(facts, cutoff = null)).map { row ->
            PlanFact(row.label, row.value, note = row.note)
        } +
        listOfNotNull(
            levelFact(goal, instrument),
            audienceFact(goal),
        )
}

@Composable
private fun audienceFact(goal: PathGoal): PlanFact? =
    if (goal.audience?.built?.value == "practitioner") {
        PlanFact(stringResource(R.string.onboarding_row_lessons), stringResource(R.string.catalog_for_professionals))
    } else {
        null
    }

@Composable
private fun levelFact(
    goal: PathGoal,
    instrument: InstrumentChoice?,
): PlanFact? {
    if (instrument != null) {
        val level = instrument.levelWords(goal.details.text("level")) ?: return null
        return PlanFact(stringResource(instrument.levelTitle), stringResource(level))
    }

    if (goal.kind != PathGoal.Kind.LANGUAGE) {
        return setupLevel(goal.details)?.let { PlanFact(stringResource(R.string.onboarding_row_level), it) }
    }

    val test = goal.details["levelTest"] as? JsonObject
    val result =
        (test?.get("lastResult") as? JsonObject)?.let {
            runCatching { ApiJson.decodeFromJsonElement(LanguageLevelTestPreparingResult.serializer(), it) }.getOrNull()
        }
    val ranges = result?.let { levelRangeFacts(it.ranges) }.orEmpty()
    return ranges.takeIf { it.isNotEmpty() }?.let {
        PlanFact(levelTestName(goal.targetLanguage), it.joinToString(" · "))
    }
}

@Composable
private fun setupLevel(details: Map<String, JsonElement>): String? {
    val level = details.text("level")
    val own = OWN_LEVELS[level]?.let { stringResource(it) }
    return when {
        level != null && level.trim().uppercase().removeSuffix("+") in CEFR_LEVELS -> level
        own != null && details.answered("level") -> own
        else -> details.text("levelNote")?.takeIf(String::isNotBlank) ?: own
    }
}

private fun Map<String, JsonElement>.answered(question: String) =
    (this["answered"] as? JsonArray)?.any { (it as? JsonPrimitive)?.contentOrNull == question } == true

private val OWN_LEVELS =
    mapOf(
        "none" to R.string.onboarding_level_none,
        "basic" to R.string.onboarding_level_basic,
        "intermediate" to R.string.onboarding_level_intermediate,
        "advanced" to R.string.onboarding_level_advanced,
    )

@Composable
internal fun PlanSoFar(
    goal: PathGoal,
    instrument: InstrumentChoice?,
) {
    val facts = planFacts(goal, instrument)
    val labelStyle = MaterialTheme.typography.bodySmall
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    // Main's receipt: one column of labels as wide as the widest (at most half), each value beside it.
    val widest =
        with(density) { facts.maxOfOrNull { measurer.measure(it.label, labelStyle).size.width }?.toDp() } ?: 0.dp

    BoxWithConstraints {
        val labelWidth = minOf(widest, (maxWidth - pageMargin() * 2) / 2)
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SectionHeader(stringResource(R.string.onboarding_plan_so_far))
            facts.forEachIndexed { index, fact ->
                if (index > 0) HorizontalDivider()
                Row(
                    Modifier
                        .fillMaxWidth()
                        .semantics(mergeDescendants = true) {
                        }.padding(vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        fact.label,
                        modifier = Modifier.width(labelWidth).alignByBaseline(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = labelStyle,
                    )
                    Column(Modifier.weight(1f).alignByBaseline()) {
                        Text(fact.value, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyMedium)
                        fact.note?.let {
                            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        }
                        fact.count?.let {
                            Text(
                                it,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodySmall.withTabularFigures(),
                            )
                        }
                    }
                }
            }
        }
    }
}
