package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.LanguagePracticeCall
import java.util.UUID
import kotlin.time.toJavaInstant

@Composable
fun PracticeConversation(
    call: LanguagePracticeCall,
    chapterId: UUID,
    goalId: UUID?,
    open: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
) {
    val with = call.character?.let { stringResource(R.string.conversation_practice_with, it.name, it.role) }

    if (call.paused) {
        // One line: the calls can't start, so the row is muted and says why at its end.
        ListRow(
            headline = { Text(stringResource(R.string.conversation_practice), color = MaterialTheme.colorScheme.onSurfaceVariant) },
            modifier = modifier,
            leading = { KindDot(LearnKind.Conversation) },
            meta = {
                Icon(painterResource(R.drawable.ic_pause_filled), contentDescription = null, modifier = Modifier.size(14.dp * glyphScale()))
                Text(stringResource(R.string.conversation_row_paused), style = MaterialTheme.typography.bodyMedium)
            },
            chevron = false,
        )
        return
    }

    ListRow(
        headline = { Text(stringResource(R.string.conversation_practice)) },
        modifier = modifier,
        onClick = { open(AppRoute.Call("practice", goalId?.toString(), chapterId.toString())) },
        leading = { KindDot(LearnKind.Conversation) },
        supporting = with?.let { text -> { Text(text) } },
    )
}

internal fun LanguagePracticeCall.offeredLimit() =
    limit?.let {
        Limit.Reached(
            LimitTier.entries.firstOrNull { tier -> tier.name.equals(it.tier.value, ignoreCase = true) } ?: LimitTier.Free,
            LimitPeriod.entries.firstOrNull { period -> period.name.equals(it.period.value, ignoreCase = true) },
            it.availableAt?.toJavaInstant(),
        )
    }

@Composable
internal fun LengthChoices(
    call: LanguagePracticeCall,
    selected: Long,
    onChange: (Long) -> Unit,
) {
    val locale = currentLocale()
    val choices = (call.minutes + call.plusMinutes).sorted()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionTitle(stringResource(R.string.conversation_call_length), Modifier.padding(top = 20.dp))
        FlowRow(
            Modifier.selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            choices.forEach { minutes ->
                SelectionChip(
                    text = formatMinutes(minutes.toInt(), locale),
                    selected = minutes == selected,
                    onClick = { onChange(minutes) },
                    role = Role.RadioButton,
                )
            }
        }
    }
}
