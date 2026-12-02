package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.AllowanceResponse
import java.text.NumberFormat

/** How much of something a Free learner gets, and how much of it is left. */
private data class Allowance(
    val left: Int,
    val total: Int,
)

private fun AllowanceResponse.item(
    kind: AllowanceItem.Kind,
    daily: Boolean,
): Allowance? {
    val item = items.firstOrNull { it.kind == kind } ?: return null
    val total = (if (daily) item.dailyLimit else item.rollingLimit) ?: return null
    val left = item.remaining ?: return null
    return Allowance(left.toInt(), total.toInt())
}

private fun AllowanceResponse.goals(): Allowance? =
    activeGoals.limit?.let { limit -> Allowance((limit - activeGoals.used).coerceAtLeast(0).toInt(), limit.toInt()) }

/**
 * Main's `FreeAllowance`: the Free plan a learner is on, with each allowance drawn as cells and what's
 * left of it, so they see what they have before what Plus adds.
 */
@Composable
internal fun FreeAllowance(
    allowance: LoadState<AllowanceResponse>,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    OutlinedCard(modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            NameRow()
            when (allowance) {
                is LoadState.Loaded -> {
                    val lines =
                        listOfNotNull(
                            allowance.value.item(AllowanceItem.Kind.LESSON_START, daily = false)?.let {
                                R.string.subscription_allowance_lessons to
                                    it
                            },
                            allowance.value.goals()?.let { R.string.subscription_allowance_goals to it },
                            allowance.value.item(AllowanceItem.Kind.UPLOAD, daily = true)?.let {
                                R.string.subscription_allowance_uploads to
                                    it
                            },
                        )
                    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        lines.forEach { (title, line) -> AllowanceLine(stringResource(title), line) }
                    }
                }

                is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = onRetry, inBar = false)
                }

                else -> {
                    CircularProgressIndicator(Modifier.size(24.dp).align(Alignment.CenterHorizontally))
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NameRow() {
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(stringResource(R.string.subscription_free), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_check_circle), contentDescription = null, modifier = Modifier.size(16.dp))
            Text(stringResource(R.string.subscription_current_plan), style = MaterialTheme.typography.labelLarge)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AllowanceLine(
    title: String,
    allowance: Allowance,
) {
    val count = NumberFormat.getIntegerInstance(currentLocale())
    val left = stringResource(R.string.subscription_allowance_left, count.format(allowance.left), count.format(allowance.total))

    Column(
        Modifier.semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Text(title, fontWeight = FontWeight.Medium)
            Text(
                left,
                Modifier.semantics { contentDescription = left },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        }
        AllowanceCells(allowance)
    }
}

/** Main's `AllowanceCells` on a screen: a cell for each use in rows of ten, the used ones in ink and the ones left pale. */
@Composable
private fun AllowanceCells(allowance: Allowance) {
    val total = allowance.total.coerceAtLeast(0)
    if (total == 0) return
    val used = (total - allowance.left).coerceIn(0, total)
    val ink = MaterialTheme.colorScheme.onSurface.copy(alpha = USED_ALPHA)
    val rows = (total + MOST_CELLS - 1) / MOST_CELLS

    Column(Modifier.fillMaxWidth().clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        repeat(rows) { row ->
            val start = row * MOST_CELLS
            val count = minOf(MOST_CELLS, total - start)
            MeterParts(
                List(if (rows > 1) MOST_CELLS else count) { index ->
                    MeterPart(
                        when {
                            index >= count -> MeterPart.Fill.Solid(Color.Transparent)
                            start + index < used -> MeterPart.Fill.Solid(ink)
                            else -> MeterPart.Fill.Track
                        },
                    )
                },
            )
        }
    }
}

private const val MOST_CELLS = 10
private const val USED_ALPHA = 0.6f
