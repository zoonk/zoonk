package com.zoonk.android.feature.onboarding.start

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.QUICK_EXPLANATION_MINUTES
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.spokenLanguage
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

private class GoalExample(
    @param:DrawableRes val icon: Int,
    val words: String,
    val quick: Boolean = false,
)

/** Main's start-page examples: an exam, a language, a subject and a quick question, each a goal sent at a tap. */
@Composable
internal fun GoalExamples(
    enabled: Boolean,
    onPick: (String) -> Unit,
) {
    val locale = currentLocale()
    val examples =
        listOf(
            GoalExample(R.drawable.ic_school, stringResource(R.string.onboarding_example_exam)),
            GoalExample(R.drawable.ic_translate, stringResource(R.string.onboarding_example_language, spokenLanguage(locale))),
            GoalExample(R.drawable.ic_menu_book, stringResource(R.string.onboarding_example_subject)),
            GoalExample(R.drawable.ic_bolt, stringResource(R.string.onboarding_example_question), quick = true),
        )
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(stringResource(R.string.onboarding_examples))
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            examples.forEachIndexed { index, example ->
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(example.words) },
                    onClick = { onPick(example.words) },
                    enabled = enabled,
                    leading = { if (example.quick) MarkIcon(example.icon, tint = MaterialTheme.zoonk.energy) else MarkIcon(example.icon) },
                    meta =
                        if (example.quick) {
                            {
                                Text(
                                    formatDuration(QUICK_EXPLANATION_MINUTES * 60L, locale),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.zoonkType.data.withTabularFigures(),
                                )
                            }
                        } else {
                            null
                        },
                )
            }
        }
    }
}
