package com.zoonk.android.feature.session

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription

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
