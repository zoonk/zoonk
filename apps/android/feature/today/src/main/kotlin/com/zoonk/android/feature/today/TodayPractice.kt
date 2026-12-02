package com.zoonk.android.feature.today

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.speaking.SpeakingPracticeRow
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.LanguageTodaySpeaking
import com.zoonk.api.models.MistakeListAvailability
import com.zoonk.api.models.MockOptions
import java.util.UUID

/** Reads only what the goal's kind can offer, and only where the section shows. */
@Composable
internal fun TodayPractice(
    store: TodayStore,
    mocks: MockStore,
    goalId: UUID,
    isExam: Boolean,
    isLanguage: Boolean,
    completedLessons: Boolean,
    savedLessons: Boolean = false,
    navigate: (AppRoute) -> Unit,
) {
    val mistakes by store.mistakes[goalId].collectShown()
    val mocks =
        if (isExam) {
            mocks.options[goalId]
                .collectShown()
                .value.value
        } else {
            null
        }
    val speaking =
        if (isLanguage) {
            store.language[goalId]
                .collectShown()
                .value.value
                ?.speaking
        } else {
            null
        }

    TodayPracticeRows(mistakes.value?.availability, mocks, speaking, completedLessons, savedLessons, navigate)
}

@Composable
fun TodayPracticeRows(
    mistakes: MistakeListAvailability?,
    mocks: MockOptions?,
    speaking: LanguageTodaySpeaking?,
    completedLessons: Boolean,
    savedLessons: Boolean = false,
    navigate: (AppRoute) -> Unit,
) {
    val mock = mocks?.takeIf { it.running != null || it.options.isNotEmpty() }
    val ready = mistakes?.ready?.toInt() ?: 0
    if (mock == null && speaking == null && ready == 0 && !completedLessons && !savedLessons) return

    val rows =
        buildList<@Composable () -> Unit> {
            mock?.let { add { MockRow(it, navigate) } }
            if (speaking != null) add { SpeakingRow(navigate) }
            if (ready > 0) add { MistakesRow(ready, navigate) }
            if (savedLessons) {
                add {
                    PracticeRow(PlaceIcon.SavedLessons.icon, stringResource(R.string.navigation_saved_lessons)) {
                        navigate(AppRoute.SavedLessons)
                    }
                }
            }
            if (completedLessons) {
                add {
                    PracticeRow(PlaceIcon.CompletedLessons.icon, stringResource(R.string.navigation_completed_lessons)) {
                        navigate(AppRoute.CompletedLessons)
                    }
                }
            }
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.today_practice_anytime))
        Column {
            rows.forEachIndexed { index, row ->
                if (index > 0) HorizontalDivider()
                row()
            }
        }
    }
}

@Composable
private fun MockRow(
    mocks: MockOptions,
    navigate: (AppRoute) -> Unit,
) {
    val running = mocks.running

    if (running != null) {
        PracticeRow(R.drawable.ic_timer, stringResource(R.string.today_continue_mock)) { navigate(AppRoute.Mock(running.id.toString())) }
        return
    }

    PracticeRow(R.drawable.ic_timer, stringResource(R.string.today_take_mock)) { navigate(AppRoute.MockChooser) }
}

@Composable
private fun SpeakingRow(navigate: (AppRoute) -> Unit) {
    SpeakingPracticeRow(onOpen = { navigate(AppRoute.Speaking()) }, modifier = Modifier.bleed(LIST_ITEM_INSET))
}

@Composable
private fun MistakesRow(
    ready: Int,
    navigate: (AppRoute) -> Unit,
) {
    val countLabel = pluralStringResource(R.plurals.today_mistakes_ready, ready, ready)

    PracticeRow(
        icon = PlaceIcon.Mistakes.icon,
        title = stringResource(R.string.today_mistakes_notebook),
        trailing = {
            Text(
                text = formatNumber(ready.toDouble(), currentLocale()),
                modifier = Modifier.semantics { contentDescription = countLabel },
            )
        },
    ) { navigate(AppRoute.Mistakes) }
}

@Composable
private fun PracticeRow(
    @DrawableRes icon: Int,
    title: String,
    trailing: (@Composable () -> Unit)? = null,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = { Icon(painterResource(icon), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        meta = trailing,
    )
}
