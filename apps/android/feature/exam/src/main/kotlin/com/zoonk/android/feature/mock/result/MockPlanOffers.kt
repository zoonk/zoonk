package com.zoonk.android.feature.mock.result

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GainMeter
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MeterSkeleton
import com.zoonk.android.ui.components.MutedText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PendingReadout
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.MockAdapt
import com.zoonk.api.models.MockPlanOfferInput.Offer
import com.zoonk.api.models.MockPlanOfferResult
import com.zoonk.api.models.MockResultPreparation
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface OfferAnswer {
    data class Outcome(
        val result: MockPlanOfferResult,
    ) : OfferAnswer

    data object Declined : OfferAnswer

    data object Failed : OfferAnswer
}

data class PlanOffers(
    val answer: OfferAnswer? = null,
    val applying: Boolean = false,
) {
    val isOpen: Boolean get() = answer == null || answer == OfferAnswer.Failed
}

/** Main's `usePlanChange`: the plan changes only on the learner's yes. */
class MockPlanOffersViewModel(
    private val store: MockRunStore,
    private val sessions: SessionSource,
    private val blockId: String,
) : ViewModel() {
    private val mutable = MutableStateFlow(PlanOffers())
    val state: StateFlow<PlanOffers> = mutable.asStateFlow()

    fun accept() {
        if (mutable.value.applying || !mutable.value.isOpen) return
        val owner = sessions.current
        mutable.update { it.copy(applying = true) }
        viewModelScope.launch {
            val answer =
                when (val result = store.adapt(blockId, Offer.SKIP)) {
                    is MutationResult.Done -> OfferAnswer.Outcome(result.value)
                    is MutationResult.Failed -> OfferAnswer.Failed
                    MutationResult.Obsolete -> null
                }
            mutable.update { state ->
                val kept = answer?.takeIf { sessions.current == owner }
                state.copy(answer = kept ?: state.answer, applying = false)
            }
        }
    }

    fun decline() {
        mutable.update { state -> if (state.isOpen) state.copy(answer = OfferAnswer.Declined) else state }
    }
}

/**
 * The preparation it measured, the single value when it didn't move. While [measuring], its readout's line names it and the
 * meter's place waits below, so nothing on the step moves when the preparation lands.
 */
@Composable
internal fun PlanStep(
    adapt: MockAdapt?,
    preparation: MockResultPreparation?,
    movedTopics: List<String>?,
    offers: PlanOffers,
    measuring: Boolean,
) {
    val pending = preparation == null && measuring
    val prepared = preparation != null || measuring
    val movedIsTitle = !prepared && movedTopics != null

    Column(
        Modifier
            .semantics(mergeDescendants = true) {
                heading()
                if (pending) progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate
            }.stepHeading(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (!prepared && !movedIsTitle) MutedText(stringResource(R.string.mock_result_your_plan))
        when {
            preparation != null -> PreparationReadout(preparation)
            pending -> PendingReadout(stringResource(R.string.mock_result_your_preparation), style = MaterialTheme.typography.displayMedium)
            movedIsTitle -> StepTitle(stringResource(R.string.mock_result_plan_moved))
            else -> adapt?.let { StepTitle(offerTitle(it)) }
        }
    }
    if (preparation != null) {
        PreparationMeter(preparation)
    } else if (pending) {
        MeterSkeleton()
    }
    if (movedTopics != null) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!movedIsTitle) SectionHeader(stringResource(R.string.mock_result_plan_moved))
            MovedTopics(movedTopics)
        }
    }
    if (adapt != null) PlanChange(adapt, offers, showTitle = prepared || movedTopics != null)
}

/** The plan already moved these earlier when the mock finished: there's nothing to answer. */
@Composable
internal fun MovedTopics(topics: List<String>) {
    TopicRows(topics.take(TOPICS_NAMED), R.drawable.ic_arrow_upward, tint = MaterialTheme.colorScheme.tertiary)
}

/** A readout's place while its value is still being measured: the line it takes, about half as wide. */
@Composable
internal fun ReadoutSkeleton() {
    Box(Modifier.fillMaxWidth(READOUT_SKELETON_WIDTH).clearAndSetSemantics {}) {
        Readout("0", Modifier.alpha(0f))
        Skeleton(Modifier.matchParentSize())
    }
}

/** Under a section's title that already says what it is ([isNamed]), the number stands alone. */
@Composable
internal fun PreparationReadout(
    preparation: MockResultPreparation,
    isNamed: Boolean = false,
) {
    val locale = currentLocale()
    val before = formatPercent(preparation.before, locale)
    val after = formatPercent(preparation.after, locale)
    val shown = if (isNamed) after else stringResource(R.string.plan_readout_study, after)
    val from =
        stringResource(if (preparation.after < preparation.before) R.string.mock_result_down_from else R.string.mock_result_up_from, before)
    val moved = before != after
    val said = if (moved) "$shown, $from" else shown

    FlowRow(
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = said },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (moved) {
            Text(
                "$before →",
                Modifier.alignByBaseline(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
        }
        Readout(shown, Modifier.alignByBaseline())
    }
}

@Composable
internal fun PreparationMeter(preparation: MockResultPreparation) {
    GainMeter(
        before = minOf(preparation.before, preparation.after).toFloat(),
        gained = (preparation.after - preparation.before).coerceAtLeast(0.0).toFloat(),
    )
}

@Composable
private fun offerTitle(adapt: MockAdapt): String {
    val lessons = adapt.skip.lessons.toInt()
    return pluralStringResource(R.plurals.mock_result_skip_title, lessons, lessons)
}

@Composable
internal fun PlanChange(
    adapt: MockAdapt,
    offers: PlanOffers,
    showTitle: Boolean,
    answers: (@Composable () -> Unit)? = null,
) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        offers.answer?.let { OfferStatus(it) }
        if (offers.isOpen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (showTitle) PlanTitle(offerTitle(adapt))
                TopicRows(adapt.skip.topics, R.drawable.ic_remove, tint = MaterialTheme.zoonk.warning)
                answers?.invoke()
            }
        }
    }
}

@Composable
private fun PlanTitle(title: String) {
    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
}

/** Main's `TopicRows`: topics the plan would skip, marked with a minus, or that now come sooner, with an arrow. */
@Composable
private fun TopicRows(
    topics: List<String>,
    @DrawableRes icon: Int,
    tint: Color,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        topics.forEachIndexed { index, topic ->
            if (index > 0) ListDivider()
            ListRow(headline = { Text(topic) }, leading = { MarkIcon(icon, tint = tint) })
        }
    }
}

/** The open question's answers inside the page, where the aside asks it; while the mock [settling], they show but wait. */
@Composable
internal fun InlinePlanAnswers(
    offers: PlanOffers,
    settling: Boolean,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(
            busy = offers.applying,
            enabled = !settling,
            focusableWhenDisabled = true,
            onClick = onAccept,
            size = ButtonSize.Small,
        ) { Text(stringResource(R.string.mock_result_skip_them)) }
        TextButton(
            onClick = onDecline,
            enabled = !offers.applying && !settling,
            focusableWhenDisabled = true,
            size = ButtonSize.Small,
        ) { Text(stringResource(R.string.mock_result_keep_them)) }
    }
}

@Composable
private fun OfferStatus(answer: OfferAnswer) {
    val applied = (answer as? OfferAnswer.Outcome)?.result?.status == MockPlanOfferResult.Status.APPLIED
    val glyph =
        with(LocalDensity.current) {
            MaterialTheme.typography.bodyMedium.lineHeight
                .toDp()
        }

    Row(
        Modifier.semantics(mergeDescendants = true) {
            liveRegion = LiveRegionMode.Polite
        },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (applied) {
            Icon(
                painterResource(R.drawable.ic_check_circle),
                contentDescription = null,
                modifier = Modifier.size(glyph),
                tint = MaterialTheme.colorScheme.tertiary,
            )
        }
        Text(answerLine(answer), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun answerLine(answer: OfferAnswer): String =
    when (answer) {
        OfferAnswer.Declined -> {
            stringResource(R.string.plan_stays_as_it_is)
        }

        OfferAnswer.Failed -> {
            stringResource(R.string.mock_result_plan_not_saved)
        }

        is OfferAnswer.Outcome -> {
            val result = answer.result
            when {
                result.status == MockPlanOfferResult.Status.UNCHANGED -> {
                    stringResource(R.string.mock_result_plan_unchanged)
                }

                else -> {
                    val lessons = result.lessonsSkipped.toInt()
                    pluralStringResource(R.plurals.mock_result_skip_done, lessons, lessons)
                }
            }
        }
    }

private const val TOPICS_NAMED = 3
private const val READOUT_SKELETON_WIDTH = 0.5f
