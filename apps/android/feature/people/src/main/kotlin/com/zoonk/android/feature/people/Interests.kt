package com.zoonk.android.feature.people

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.rows
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.ProfileInterest

/** What someone does with a thing they like, in the order they're listed. */
enum class InterestKind(
    val value: String,
    @param:StringRes val label: Int,
    /** In the empty field for one of these. */
    @param:StringRes val example: Int,
    @param:DrawableRes val icon: Int,
) {
    Read("read", R.string.people_interest_read, R.string.people_example_read, R.drawable.ic_book_2),
    Watch("watch", R.string.people_interest_watch, R.string.people_example_watch, R.drawable.ic_tv),
    Listen("listen", R.string.people_interest_listen, R.string.people_example_listen, R.drawable.ic_headphones),

    /** An instrument, a sport or a board game as often as a video game. */
    Play("play", R.string.people_interest_play, R.string.people_example_play, R.drawable.ic_extension),
    Do("do", R.string.people_interest_do, R.string.people_example_do, R.drawable.ic_celebration),
    Use("use", R.string.people_interest_use, R.string.people_example_use, R.drawable.ic_build),
    ;

    companion object {
        /** Null for a kind newer than the build. */
        fun of(value: String): InterestKind? = entries.find { it.value == value }
    }
}

/** What someone likes, with the kinds there are to narrow it to. One of a kind newer than the build still shows, with no mark. */
internal fun LazyGridScope.interests(
    interests: List<ProfileInterest>,
    picked: InterestKind?,
    onKind: (InterestKind?) -> Unit,
    navigate: (AppRoute) -> Unit,
) {
    val kinds = InterestKind.entries.filter { kind -> interests.any { it.verb.value == kind.value } }
    val shown = picked?.takeIf { it in kinds }
    if (kinds.size > 1) {
        wide(key = "kinds") {
            FilterChips(
                listOf(FilterTab(null, stringResource(R.string.people_all), interests.size.toLong(), selected = shown == null)) +
                    kinds.map { kind ->
                        val count = interests.count { it.verb.value == kind.value }.toLong()
                        FilterTab(kind.value, stringResource(kind.label), count, selected = kind == shown)
                    },
                stringResource(R.string.people_tab_interests),
                onSelect = { onKind(it?.let(InterestKind::of)) },
                Modifier.padding(top = 12.dp).bleed(LIST_ITEM_INSET),
            )
        }
    }
    rows(interests.filter { shown == null || it.verb.value == shown.value }, key = { "interest-${it.id}" }) { interest ->
        val product = interest.product
        val line = interest.line ?: product?.name
        ListRow(
            headline = { Text(interest.title) },
            leading = {
                InterestKind
                    .of(
                        interest.verb.value,
                    )?.let { MarkIcon(it.icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            },
            onClick = product?.let { { navigate(AppRoute.Product(it.brandSlug, it.slug)) } },
            meta = line?.let { { Text(it, style = MaterialTheme.typography.bodySmall) } },
            chevronSpace = interests.any { it.product != null },
        )
    }
}
