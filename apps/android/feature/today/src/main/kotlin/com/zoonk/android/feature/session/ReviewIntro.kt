package com.zoonk.android.feature.session

import android.content.Context
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.content.edit
import com.zoonk.android.R
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import java.util.UUID

/** How many reviews of each goal were started here: the first ones say what a review is. */
internal class ReviewStarts(
    context: Context,
) {
    private val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun isNew(goalId: UUID): Boolean = preferences.getInt(key(goalId), 0) < INTRO_FOR_STARTS

    fun note(goalId: UUID) = preferences.edit { putInt(key(goalId), preferences.getInt(key(goalId), 0) + 1) }

    private fun key(goalId: UUID) = "review_intro_starts:$goalId"

    private companion object {
        const val FILE = "session"
        const val INTRO_FOR_STARTS = 3
    }
}

@Composable
internal fun rememberReviewStarts(): ReviewStarts {
    val context = LocalContext.current
    return remember(context) { ReviewStarts(context) }
}

@Composable
internal fun ReviewIntro(modifier: Modifier = Modifier) {
    var expanded by rememberSaveable { mutableStateOf(false) }

    DisclosureRow(
        title = stringResource(R.string.session_review_intro_title),
        expanded = expanded,
        onExpandedChange = { expanded = it },
        leading = { MarkIcon(LearnKind.Review.icon) },
        modifier = modifier.bleed(LIST_ITEM_INSET),
    ) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            IntroRow(
                R.drawable.ic_hourglass_bottom,
                stringResource(R.string.session_review_intro_forget_title),
                stringResource(R.string.session_review_intro_forget),
            )
            ListDivider()
            IntroRow(
                R.drawable.ic_event_upcoming,
                stringResource(R.string.session_review_intro_spacing_title),
                stringResource(R.string.session_review_intro_spacing),
            )
            ListDivider()
            IntroRow(
                R.drawable.ic_timer,
                stringResource(R.string.session_review_intro_short_title),
                stringResource(R.string.session_review_intro_short),
            )
        }
    }
}

@Composable
private fun IntroRow(
    @DrawableRes icon: Int,
    title: String,
    description: String,
) {
    ListRow(
        headline = { Text(title) },
        leading = { MarkIcon(icon) },
        supporting = listRowDescription(description),
    )
}
