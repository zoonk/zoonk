package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.mock.runner.StepTitle
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GainMeter
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MockAdapt
import com.zoonk.api.models.MockPlanOfferInput.Offer
import com.zoonk.api.models.MockPlanOfferResult
import com.zoonk.api.models.MockResultPreparation
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.DecimalFormat
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToLong

sealed interface OfferAnswer {
    data class Outcome(
        val result: MockPlanOfferResult,
    ) : OfferAnswer

    data object Declined : OfferAnswer

    data object Failed : OfferAnswer
}

data class PlanOffers(
    val answers: Map<Offer, OfferAnswer> = emptyMap(),
    val applying: Boolean = false,
)

private val OfferAnswer?.isSettled: Boolean get() = this != null && this != OfferAnswer.Failed

/** Main's `usePlanChange`: one question at a time; the plan changes only on the learner's yes. */
class MockPlanOffersViewModel(
    private val store: MockRunStore,
    private val sessions: SessionSource,
    private val blockId: String,
) : ViewModel() {
    private val mutable = MutableStateFlow(PlanOffers())
    val state: StateFlow<PlanOffers> = mutable.asStateFlow()

    /** Says yes to [offer] for the session that tapped it. */
    fun accept(offer: Offer) {
        if (mutable.value.applying || mutable.value.answers[offer].isSettled) return
        val owner = sessions.current
        mutable.update { it.copy(applying = true) }
        viewModelScope.launch {
            val answer =
                when (val result = store.adapt(blockId, offer)) {
                    is MutationResult.Done -> OfferAnswer.Outcome(result.value)
                    is MutationResult.Failed -> OfferAnswer.Failed
                    MutationResult.Obsolete -> null
                }
            mutable.update { state ->
                val kept = answer?.takeIf { sessions.current == owner }
                state.copy(answers = state.answers + listOfNotNull(kept?.let { offer to it }), applying = false)
            }
        }
    }

    fun decline(offer: Offer) {
        mutable.update { state ->
            if (state.answers[offer].isSettled) state else state.copy(answers = state.answers + (offer to OfferAnswer.Declined))
        }
    }
}

/** The offer the learner answers now: the next ones show once this one is answered. */
internal fun PlanOffers.open(adapt: MockAdapt?): Offer? = planOffers(adapt).firstOrNull { !answers[it].isSettled }

fun planOffers(adapt: MockAdapt?): List<Offer> = listOfNotNull(Offer.SKIP.takeIf { adapt != null })

/** A share the learner would read as unchanged ("41% → 41%") isn't news. */
internal fun MockResultPreparation.hasMoved(): Boolean = (before * PERCENT).roundToLong() != (after * PERCENT).roundToLong()

@Composable
internal fun PlanStep(
    adapt: MockAdapt?,
    preparation: MockResultPreparation?,
    movedTopics: List<String>?,
    offers: PlanOffers,
) {
    val question = offers.open(adapt) ?: planOffers(adapt).firstOrNull()
    val movedIsTitle = preparation == null && movedTopics != null

    Column(Modifier.semantics(mergeDescendants = true) { heading() }.stepHeading(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        // A title saying what moved already says it's the plan, so the chip would repeat it.
        when {
            preparation != null -> StepLabel(stringResource(R.string.mock_result_your_preparation))
            !movedIsTitle -> StepLabel(stringResource(R.string.mock_result_your_plan))
        }
        when {
            preparation != null -> PreparationReadout(preparation, MaterialTheme.typography.displayMedium)
            movedIsTitle -> StepTitle(stringResource(R.string.mock_result_plan_moved))
            else -> question?.let { StepTitle(offerTitle(it, adapt)) }
        }
    }
    preparation?.let { PreparationMeter(it) }
    movedTopics?.let { MovedTopics(it, showTitle = !movedIsTitle) }
    if (adapt != null && planOffers(adapt).isNotEmpty()) PlanChange(adapt, offers, showTitle = preparation != null || movedTopics != null)
}

/** The plan already moved these earlier when the mock finished: there's nothing to answer. */
@Composable
internal fun MovedTopics(
    topics: List<String>,
    showTitle: Boolean = true,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (showTitle) Text(stringResource(R.string.mock_result_plan_moved), style = MaterialTheme.typography.bodyMedium)
        topics.take(TOPICS_NAMED).forEach {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun StepLabel(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

/** Main's `PreparationReadout`: "18% prepared", with the points it moved signed at the end ("+4"); TalkBack hears where it came from. */
@Composable
internal fun PreparationReadout(
    preparation: MockResultPreparation,
    style: TextStyle,
) {
    val locale = currentLocale()
    val before = formatPercent(preparation.before, locale)
    val shown = stringResource(R.string.mock_result_prepared, formatPercent(preparation.after, locale))
    val from =
        stringResource(if (preparation.after < preparation.before) R.string.mock_result_down_from else R.string.mock_result_up_from, before)
    val points = ((preparation.after - preparation.before) * PERCENT).roundToLong()

    Row(
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = "$shown, $from" },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        Readout(shown, Modifier.weight(1f), style = style)
        if (points != 0L) {
            Text(
                formatSigned(points, locale),
                Modifier.padding(bottom = 4.dp),
                color = if (points > 0) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        }
    }
}

private fun formatSigned(
    value: Long,
    locale: Locale,
): String = NumberFormat.getIntegerInstance(locale).apply { (this as? DecimalFormat)?.positivePrefix = "+" }.format(value)

@Composable
internal fun PreparationMeter(preparation: MockResultPreparation) {
    GainMeter(
        before = minOf(preparation.before, preparation.after).toFloat(),
        gained = (preparation.after - preparation.before).coerceAtLeast(0.0).toFloat(),
    )
}

internal class OfferCopy(
    val title: String,
    val accept: String,
    val decline: String,
)

@Composable
private fun offerTitle(
    offer: Offer,
    adapt: MockAdapt?,
): String =
    when (offer) {
        Offer.SKIP -> {
            val lessons = adapt?.skip?.lessons?.toInt() ?: 0
            pluralStringResource(R.plurals.mock_result_skip_title, lessons, lessons)
        }
    }

@Composable
internal fun offerCopy(
    offer: Offer,
    adapt: MockAdapt,
): OfferCopy =
    when (offer) {
        Offer.SKIP -> {
            OfferCopy(
                title = offerTitle(offer, adapt),
                accept = stringResource(R.string.mock_result_skip_them),
                decline = stringResource(R.string.mock_result_keep_them),
            )
        }
    }

@Composable
internal fun PlanChange(
    adapt: MockAdapt,
    offers: PlanOffers,
    showTitle: Boolean,
    answers: (@Composable (Offer) -> Unit)? = null,
) {
    val open = offers.open(adapt)

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        OfferStatus(adapt, offers)
        open?.let { offer ->
            val copy = offerCopy(offer, adapt)
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (showTitle) Text(copy.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                SkipRows(adapt.skip.topics)
                answers?.invoke(offer)
            }
        }
    }
}

/** Main's `SkipRows`: each topic the offer would skip, marked with an amber minus. */
@Composable
private fun SkipRows(topics: List<String>) {
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        topics.forEachIndexed { index, topic ->
            if (index > 0) ListDivider()
            ListRow(headline = { Text(topic) }, leading = { MarkIcon(R.drawable.ic_remove, tint = MaterialTheme.zoonk.warning) })
        }
    }
}

/** The open question's answers inside the page, where the aside asks it. */
@Composable
internal fun InlinePlanAnswers(
    adapt: MockAdapt,
    offer: Offer,
    offers: PlanOffers,
    onAccept: (Offer) -> Unit,
    onDecline: (Offer) -> Unit,
) {
    val copy = offerCopy(offer, adapt)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(busy = offers.applying, onClick = { onAccept(offer) }, size = ButtonSize.Small) { Text(copy.accept) }
        TextButton(onClick = { onDecline(offer) }, enabled = !offers.applying, size = ButtonSize.Small) { Text(copy.decline) }
    }
}

/** Main's `PlanChangeStatus`: one line per answer that changed something or failed; a no says nothing. */
@Composable
private fun OfferStatus(
    adapt: MockAdapt,
    offers: PlanOffers,
) {
    val lines =
        planOffers(adapt).mapNotNull { offer ->
            val answer = offers.answers[offer] ?: return@mapNotNull null
            val applied = (answer as? OfferAnswer.Outcome)?.result?.status == MockPlanOfferResult.Status.APPLIED
            answerLine(answer)?.let { it to applied }
        }
    val declinedAll = planOffers(adapt).let { all -> all.isNotEmpty() && all.all { offers.answers[it] == OfferAnswer.Declined } }
    // Declining writes nothing, so the step would still read as an open question.
    val shown = if (declinedAll) listOf(stringResource(R.string.plan_stays_as_it_is) to false) else lines
    if (shown.isEmpty()) return
    val glyph =
        with(LocalDensity.current) {
            MaterialTheme.typography.bodyMedium.lineHeight
                .toDp()
        }

    Column(
        Modifier.semantics(mergeDescendants = true) {
            liveRegion = LiveRegionMode.Polite
        },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        shown.forEach { (line, applied) ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (applied) {
                    Icon(
                        painterResource(R.drawable.ic_check_circle),
                        contentDescription = null,
                        modifier = Modifier.size(glyph),
                        tint = MaterialTheme.colorScheme.tertiary,
                    )
                }
                Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun answerLine(answer: OfferAnswer): String? =
    when (answer) {
        OfferAnswer.Declined -> {
            null
        }

        OfferAnswer.Failed -> {
            stringResource(R.string.mock_result_plan_not_saved)
        }

        is OfferAnswer.Outcome -> {
            val result = answer.result
            when {
                result.status != MockPlanOfferResult.Status.APPLIED -> {
                    stringResource(R.string.mock_result_plan_unchanged)
                }

                else -> {
                    val lessons = result.lessonsSkipped.toInt()
                    pluralStringResource(R.plurals.mock_result_skip_done, lessons, lessons)
                }
            }
        }
    }

private const val PERCENT = 100.0
private const val TOPICS_NAMED = 3
