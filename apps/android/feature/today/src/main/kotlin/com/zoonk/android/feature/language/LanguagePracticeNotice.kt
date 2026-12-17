package com.zoonk.android.feature.language

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.api.models.LanguageTodayPronunciation
import java.util.UUID

/** Today's one language notice (main's `PronunciationNotice`): the words due to be said again. */
@Composable
fun LanguagePracticeNotice(
    goalId: UUID,
    pronunciation: LanguageTodayPronunciation?,
    layout: SuggestionLayout,
    open: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (pronunciation == null) {
        return
    }

    val title = pluralStringResource(R.plurals.language_say_again, pronunciation.count.toInt(), pronunciation.count.toInt())
    PracticeNotice(
        label = title,
        summary = title,
        description = formatList(pronunciation.words, currentLocale()),
        action = stringResource(R.string.language_say_them),
        mark = SuggestionMark.Symbol(R.drawable.ic_mic),
        layout = layout,
        modifier = modifier,
    ) { open(AppRoute.Pronunciation(goalId.toString())) }
}

@Composable
private fun PracticeNotice(
    label: String,
    summary: String,
    description: String,
    action: String,
    mark: SuggestionMark,
    layout: SuggestionLayout,
    modifier: Modifier,
    onOpen: () -> Unit,
) {
    Suggestion(
        label = label,
        summary = summary,
        layout = layout,
        modifier = modifier,
        mark = mark,
        lineAction = { SuggestionAction(action, onOpen, secondary = true) },
    ) {
        SuggestionHeader(label)
        SuggestionDescription(description)
        SuggestionActions {
            SuggestionAction(
                action,
                {
                    close()
                    onOpen()
                },
                secondary = true,
            )
        }
    }
}
