package com.zoonk.android.feature.language

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.RowPicture
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.LanguageTodayPronunciation
import java.util.UUID

/** Today's one language notice (main's `PronunciationNotice`): the words due to be said again. */
@Composable
fun LanguagePracticeNotice(
    goalId: UUID,
    pronunciation: LanguageTodayPronunciation?,
    open: (AppRoute) -> Unit,
) {
    if (pronunciation == null) {
        return
    }

    val title = pluralStringResource(R.plurals.language_say_again, pronunciation.count.toInt(), pronunciation.count.toInt())
    ListRow(
        headline = { Text(title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leadingIsGlyph = false,
        leading = { RowPicture { PlaceMark(R.drawable.ic_mic) } },
        onClick = { open(AppRoute.Pronunciation(goalId.toString())) },
    )
}
