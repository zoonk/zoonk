package com.zoonk.android.feature.activities

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentBeforeAfterFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentBeforeAfterFieldsAfter
import com.zoonk.api.models.PlayableLibraryStepActivityContentBeforeAfterFieldsAfterFactsInner
import java.util.Locale
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentBeforeAfterValue as BeforeAfterContent

private typealias BeforeAfterState = PlayableLibraryStepActivityContentBeforeAfterFieldsAfter
private typealias Fact = PlayableLibraryStepActivityContentBeforeAfterFieldsAfterFactsInner

val beforeAfterRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_badge_before_after, R.drawable.ic_compare_arrows) },
        canvas = { BeforeAfterActivity(it) },
        showsData = { true },
    )

@Composable
private fun BeforeAfterActivity(props: ActivityProps) {
    val content = (props.content as BeforeAfterContent).value
    val fields = content.fields
    val locale = currentLocale()
    var revealed by rememberSaveable { mutableStateOf(false) }
    val showsAfter = revealed || props.isChecked
    val highlightId =
        (content.check as? NumericCheckValue)?.let {
            it.value.output ?: fields.before.facts
                .firstOrNull()
                ?.id
        }
    val ratios = fields.before.facts.associate { it.id to changeRatio(fields, it.id) }
    val afterFocus = remember { FocusRequester() }
    LaunchedEffect(revealed) { if (revealed) afterFocus.requestFocus() }

    ActivityCanvas {
        StateCard(fields.before, other = fields.after, isAfter = false, highlightId = highlightId, ratios = null, showsChange = false)
        val changeStyle = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
        Row(Modifier.padding(horizontal = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LineMarker(changeStyle) {
                Icon(
                    painterResource(R.drawable.ic_arrow_downward),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            RichText(fields.change, style = changeStyle)
        }
        // The after state holds its room from the start, so showing it or checking moves nothing.
        Box {
            StateCard(
                fields.after,
                other = fields.before,
                isAfter = true,
                highlightId = highlightId,
                ratios = ratios,
                showsChange = props.isChecked,
                hidden = !showsAfter,
                modifier =
                    if (showsAfter) {
                        Modifier.focusRequester(afterFocus).focusable()
                    } else {
                        Modifier.reservesRoom()
                    },
            )
            if (!showsAfter) {
                ShowAfterButton(fields.after.label, Modifier.matchParentSize()) { revealed = true }
            }
        }
    }
}

@Composable
private fun ShowAfterButton(
    label: String,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val dashed = MaterialTheme.zoonk.vizAccent.copy(alpha = DASHED)
    OutlinedButton(
        onClick = onClick,
        modifier =
            modifier.drawBehind {
                val width = 2.dp.toPx()
                drawRoundRect(
                    dashed,
                    topLeft = Offset(width / 2, width / 2),
                    size = Size(size.width - width, size.height - width),
                    cornerRadius = CornerRadius(12.dp.toPx()),
                    style = Stroke(width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx()))),
                )
            },
        shape = RoundedCornerShape(ZoonkRadius.option),
        border = null,
    ) {
        Icon(
            painterResource(R.drawable.ic_visibility),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = MaterialTheme.zoonk.vizAccent,
        )
        Text(
            stringResource(R.string.activities_before_after_show, label),
            modifier = Modifier.padding(start = 8.dp),
            color = MaterialTheme.zoonk.vizAccent,
            style = MaterialTheme.typography.labelLarge,
        )
    }
}

@Composable
private fun StateCard(
    state: BeforeAfterState,
    other: BeforeAfterState,
    isAfter: Boolean,
    highlightId: String?,
    ratios: Map<String, Double?>?,
    showsChange: Boolean,
    modifier: Modifier = Modifier,
    hidden: Boolean = false,
) {
    val accent = MaterialTheme.zoonk.vizAccent

    Surface(
        modifier = modifier.fillMaxWidth().semantics { contentDescription = state.label },
        shape = RoundedCornerShape(ZoonkRadius.option),
        color = if (isAfter) accent.copy(alpha = SOFT) else MaterialTheme.colorScheme.surface,
        border = if (isAfter) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                state.label,
                color = if (isAfter) accent else MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.titleSmall,
            )
            state.facts.forEach { fact ->
                FactRow(
                    fact,
                    other = other.facts.find { it.id == fact.id },
                    isAfter = isAfter,
                    change = ratios?.get(fact.id)?.let(::describeChange),
                    showsChange = showsChange,
                    hidden = hidden,
                    highlighted = fact.id == highlightId,
                )
            }
            RichText(state.description, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun FactRow(
    fact: Fact,
    other: Fact?,
    isAfter: Boolean,
    change: FactChange?,
    showsChange: Boolean,
    hidden: Boolean,
    highlighted: Boolean,
) {
    val locale = currentLocale()
    val accent = MaterialTheme.zoonk.vizAccent
    val shares = if (isAfter) barShares(other?.value ?: 0.0, fact.value) else barShares(fact.value, other?.value ?: 0.0)
    val share = remember { Animatable(shares.first) }

    LaunchedEffect(isAfter, hidden) {
        if (isAfter && !hidden) share.animateTo(shares.second, tween(GROW_MILLIS, easing = ZoonkMotion.EaseOut))
    }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                fact.label,
                modifier = Modifier.weight(1f),
                color = if (isAfter) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                formatAmount(fact.value, locale, fact.unit),
                color = if (isAfter) accent else MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleMedium.withTabularFigures(),
            )
        }
        Box(
            Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(CircleShape)
                .background(if (isAfter) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceContainerHigh),
        ) {
            Box(
                Modifier
                    .fillMaxWidth(share.value)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .background(if (isAfter) accent else MaterialTheme.colorScheme.onSurfaceVariant),
            )
        }
        // Each fact's change keeps its place until a check says it.
        if (change != null) {
            Surface(
                modifier = if (showsChange) Modifier else Modifier.reservesRoom(),
                shape = CircleShape,
                color = if (highlighted) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.surface,
                contentColor = if (highlighted) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSurface,
            ) {
                Text(
                    changeLabel(change, locale),
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                    style =
                        MaterialTheme.typography.labelMedium
                            .withTabularFigures()
                            .copy(fontWeight = FontWeight.SemiBold),
                )
            }
        }
    }
}

@Composable
private fun changeLabel(
    change: FactChange,
    locale: Locale,
): String =
    when (change) {
        FactChange.Same -> stringResource(R.string.activities_before_after_no_change)
        is FactChange.Percent -> formatAmount(change.percent, locale, "%", signed = true)
        is FactChange.Less -> stringResource(R.string.activities_before_after_less, formatAmount(change.times, locale))
        is FactChange.More -> stringResource(R.string.activities_before_after_more, formatAmount(change.times, locale))
    }

/** Core's `changeRatio`: a fact's after value over its before value. */
internal fun changeRatio(
    fields: PlayableLibraryStepActivityContentBeforeAfterFields,
    factId: String,
): Double? {
    val before =
        fields.before.facts
            .find { it.id == factId }
            ?.value
    val after =
        fields.after.facts
            .find { it.id == factId }
            ?.value
    return if (before == null || after == null || before == 0.0) null else after / before
}

private const val SOFT = 0.16f
private const val DASHED = 0.4f
private const val GROW_MILLIS = 700
