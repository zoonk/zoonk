package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.LanguagePracticeCall
import kotlin.time.toJavaInstant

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
        SectionHeader(stringResource(R.string.conversation_call_length), Modifier.padding(top = 20.dp))
        SelectionChips(Modifier.selectableGroup()) {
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
