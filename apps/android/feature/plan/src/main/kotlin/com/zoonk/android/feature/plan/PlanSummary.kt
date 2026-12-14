package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.language.LevelValue
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PathPhase
import com.zoonk.api.models.PlanPlacementTest
import kotlin.math.min

/**
 * Main's `PlanSummary`, the Plan's top: the goal's measure as its readout over the plan's meter, with the exam's day
 * beside it. The measure opens what it counts. [suggestion] is what the plan suggests now; a paused goal says so under
 * it.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PlanSummary(
    page: PlanPageState,
    standing: Standing?,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    onAudience: (() -> Unit)? = null,
    onExamDate: (() -> Unit)? = null,
    suggestion: (@Composable () -> Unit)? = null,
) {
    var open by rememberSaveable { mutableStateOf(false) }

    Column(modifier.fillMaxWidth()) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = if (standing == null) Arrangement.End else Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            standing?.let { StandingReadout(page, it) { open = true } }
            ExamDay(page, onExamDate)
        }
        PlanMeter(page, standing)
        suggestion?.let { Box(Modifier.padding(top = 16.dp)) { it() } }
        Column(Modifier.padding(top = 8.dp)) {
            if (page.isPaused) {
                ListRow(
                    headline = { Text(stringResource(R.string.plan_paused)) },
                    modifier = Modifier.bleed(LIST_ITEM_INSET),
                    leading = { MarkIcon(R.drawable.ic_pause) },
                )
            }
            onAudience?.let { opens ->
                if (page.isPaused && page.goal.audience
                        ?.built
                        ?.value == PRACTITIONER
                ) {
                    HorizontalDivider()
                }
                PlanAudienceRow(page.goal.audience, opens, Modifier.bleed(LIST_ITEM_INSET))
            }
        }
    }

    if (open && standing != null) {
        DetailsSheet(standingTitle(standing), onDismiss = { open = false }) {
            when (standing) {
                is Standing.Language -> {
                    val test = page.plan.placementTest
                    if (standing.progress.level == null && test is PlanPlacementTest.PlanPlacementTestLanguageValue &&
                        test.value.result == null &&
                        test.isShown()
                    ) {
                        PlanPlacementTestRow(test, page.goal.targetLanguage) { links.placementTest(true) }
                    }
                    LanguageDetails(standing, links)
                }

                else -> {
                    PreparationDetails(standing, links)
                }
            }
        }
    }
}

@Composable
fun planReadoutStyle() = MaterialTheme.typography.displayLarge

@Composable
private fun StandingReadout(
    page: PlanPageState,
    standing: Standing,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val style = planReadoutStyle()
    val lessonsDone =
        (standing as? Standing.Progress)
            ?.takeIf { it.done + it.known > 0 && it.total > 0 }
            ?.let { lessonsDoneSpoken(it.done + it.known, it.total) }

    Box(
        Modifier
            .clip(MaterialTheme.shapes.small)
            .semantics { lessonsDone?.let { stateDescription = it } }
            .clickable(onClickLabel = standingTitle(standing), role = Role.Button, onClick = onOpen),
    ) {
        when (standing) {
            is Standing.Preparation -> {
                val share = formatPercent(standing.progress.preparation?.value ?: 0.0, locale)
                Readout(stringResource(R.string.plan_readout_study, share), style = style)
            }

            is Standing.Progress -> {
                val share = if (standing.total > 0) min(1.0, (standing.done + standing.known).toDouble() / standing.total) else 0.0
                Readout(stringResource(R.string.plan_readout_done, formatProgressShare(share, locale)), style = style)
            }

            is Standing.Language -> {
                val result = (page.plan.placementTest as? PlanPlacementTest.PlanPlacementTestLanguageValue)?.value?.result
                val ranges = result?.let { levelRangeFacts(it.ranges) }.orEmpty()
                val level = standing.progress.level
                if (ranges.isNotEmpty()) {
                    Text(ranges.joinToString(" · "), style = MaterialTheme.typography.headlineSmall)
                } else {
                    LevelValue(level?.label ?: stringResource(R.string.plan_not_yet), level?.target, style)
                }
            }
        }
    }
}

/** Beside an exam goal's measure: the exam's day, or the way to add it. */
@Composable
private fun ExamDay(
    page: PlanPageState,
    onExamDate: (() -> Unit)?,
) {
    if (!page.isExam) return
    val examDate = page.plan.examDate ?: return
    val opens = onExamDate ?: return
    if (examDate.date != null) ExamDateReadout(examDate, opens) else AddExamDateButton(opens)
}

/** An exam's preparation as one bar; any other plan's phases, each as wide as its lessons. */
@Composable
private fun PlanMeter(
    page: PlanPageState,
    standing: Standing?,
) {
    if (standing is Standing.Preparation) {
        PreparationBar(standing.progress.preparation?.value ?: 0.0, Modifier.padding(top = 12.dp).fillMaxWidth())
        return
    }
    if (page.isExam) return
    val phases = page.plan.walkedPhases
    if (phases.isNotEmpty()) PhasesMeter(phases, Modifier.padding(top = 12.dp).fillMaxWidth())
    phases.firstOrNull { it.state == PathPhase.State.CURRENT }?.let {
        val name = phaseName(it)
        Text(
            phaseRowName(it, byPlace = it.ownChapter(name) == null && it.isNamedLikeAChapter(name)),
            Modifier.padding(top = 6.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun PreparationBar(
    share: Double,
    modifier: Modifier,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val fill = MaterialTheme.colorScheme.tertiary
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl

    Canvas(modifier.height(6.dp).clearAndSetSemantics {}) {
        val radius = CornerRadius(size.height / 2)
        drawRoundRect(track, Offset.Zero, size, radius)
        val done = (size.width * share.toFloat().coerceIn(0f, 1f)).let { if (it > 0f) it.coerceAtLeast(size.height) else 0f }
        if (done > 0f) drawRoundRect(fill, Offset(if (rtl) size.width - done else 0f, 0f), Size(done, size.height), radius)
    }
}
