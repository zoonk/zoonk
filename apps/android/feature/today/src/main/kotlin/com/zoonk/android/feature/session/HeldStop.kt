package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.today.DayMinutes
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.limitWords

/**
 * Main's `LockedWords`: a next stop the cap holds says the cap, with the free step the contract names under it.
 * Kind and minutes show over the title only once the lesson opens again: held, they'd belong to a lesson the screen doesn't offer.
 */
@Composable
internal fun HeldWords(
    step: DayStep,
    limit: Limit.Reached,
    free: DayStep?,
    onFree: (DayStep) -> Unit,
) {
    val words = limitWords(limit, LimitSubject.Lessons)
    if (words.opened) UpNextKicker(step)
    StageTitle(words.title ?: blockTitle(step))
    words.line?.let { StageText(it) }
    free?.let { other ->
        ListRow(
            headline = { Text(blockTitle(other)) },
            modifier = Modifier.padding(top = 24.dp).bleed(LIST_ITEM_INSET).fillMaxWidth(),
            leading = { KindMark(other.learnKind) },
            meta = { DayMinutes(other.estimatedMinutes) },
            onClick = { onFree(other) },
        )
    }
}

@Composable
internal fun HeldSubscribe(
    navigator: AppNavigator,
    modifier: Modifier,
) {
    Button(onClick = { navigator.open(AppRoute.Subscription) }, modifier = modifier) {
        Text(stringResource(R.string.subscription_subscribe))
    }
}
