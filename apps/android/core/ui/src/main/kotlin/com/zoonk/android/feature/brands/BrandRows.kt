package com.zoonk.android.feature.brands

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.FollowedBrand

/** Where a followed brand's row goes: the course that teaches what's new, else the brand, whose page is where following it ends. */
val FollowedBrand.route: AppRoute
    get() = news?.courseId?.takeIf { isNew }?.let { AppRoute.CatalogCourse(it.toString()) } ?: AppRoute.Brand(slug)

/** A followed brand with its newest thing, and a dot while the learner hasn't opened it. */
@Composable
fun FollowedBrandRow(
    brand: FollowedBrand,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(brand.name) },
        modifier = modifier,
        onClick = onClick,
        leading = { CompanyMark(brand.mark) },
        leadingIsGlyph = false,
        supporting = brand.news?.let { listRowDescription(it.title) },
        // At the row's end at any text size, where a value would move under the words.
        trailing = if (brand.isNew) ({ NewMark() }) else null,
        chevron = true,
    )
}

/**
 * A brand with the one thing to do about it ([action], a button) at its end. At large text the button goes under the words,
 * so a long name keeps its words whole.
 */
@Composable
fun BrandActionRow(
    brand: BrandMark,
    line: String? = null,
    onClick: (() -> Unit)? = null,
    action: @Composable () -> Unit,
) {
    val stacked = isLargeText()
    // A row's footer starts after a symbol, and a brand's mark is wider.
    val wordsStart = companyMarkSize() - rowMarkSize()
    ListRow(
        headline = { Text(brand.name) },
        onClick = onClick,
        leading = { CompanyMark(brand) },
        leadingIsGlyph = false,
        supporting = listRowDescription(line),
        footer = if (stacked) ({ Box(Modifier.padding(start = wordsStart)) { action() } }) else null,
        trailing = action.takeUnless { stacked },
        chevron = false,
    )
}

/** Something from a brand the learner hasn't opened yet. */
@Composable
private fun NewMark() {
    val spoken = stringResource(R.string.brands_new)
    Box(
        Modifier
            .size(8.dp * glyphScale())
            .background(MaterialTheme.colorScheme.tertiary, CircleShape)
            .semantics { contentDescription = spoken },
    )
}
