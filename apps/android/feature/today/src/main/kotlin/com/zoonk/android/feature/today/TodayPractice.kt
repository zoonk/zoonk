package com.zoonk.android.feature.today

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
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
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.LanguageTodaySpeaking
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
    lessons: Boolean,
    readyMistakes: Long,
    mockIsNext: Boolean = false,
    navigate: (AppRoute) -> Unit,
) {
    // A mock that is the next stop already sits above as the page's tile, so the row would offer it twice.
    val mocks =
        if (isExam && !mockIsNext) {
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

    TodayPracticeRows(readyMistakes, mocks, speaking, lessons, navigate)
}

/** A null [readyMistakes] leaves the notebook out: without a goal it has nothing to show until a mistake is in it. */
@Composable
fun TodayPracticeRows(
    readyMistakes: Long?,
    mocks: MockOptions?,
    speaking: LanguageTodaySpeaking?,
    lessons: Boolean,
    navigate: (AppRoute) -> Unit,
) {
    val mock = mocks?.takeIf { it.running != null || it.options.isNotEmpty() }

    val rows =
        buildList<@Composable () -> Unit> {
            mock?.let { add { MockRow(it, navigate) } }
            if (speaking != null) add { SpeakingRow(navigate) }
            if (readyMistakes != null) add { MistakesRow(readyMistakes.toInt(), navigate) }
            if (lessons) {
                add {
                    PracticeRow(PlaceIcon.Lessons.icon, stringResource(R.string.navigation_lessons)) {
                        navigate(AppRoute.Lessons())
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
    PracticeRow(
        icon = PlaceIcon.Mistakes.icon,
        title = stringResource(R.string.today_mistakes_notebook),
        trailing =
            if (ready > 0) {
                {
                    val countLabel = pluralStringResource(R.plurals.today_mistakes_ready, ready, ready)
                    Text(
                        text = formatNumber(ready.toDouble(), currentLocale()),
                        modifier = Modifier.semantics { contentDescription = countLabel },
                    )
                }
            } else {
                null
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
        leading = { PlaceMark(icon) },
        meta = trailing,
    )
}
