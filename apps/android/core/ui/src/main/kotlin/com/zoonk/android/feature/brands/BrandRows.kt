package com.zoonk.android.feature.brands

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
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
import com.zoonk.android.ui.components.ROW_PICTURE_SIZE
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.api.models.BrandNews
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.FollowedProduct

/** Where what someone follows goes: what's new while it's new, else its own page, where following it ends. */
val FollowedBrand.route: AppRoute
    get() = news?.takeIf { isNew }?.route(slug) ?: AppRoute.Brand(slug)

val FollowedProduct.route: AppRoute
    get() = news?.takeIf { isNew }?.route(brand.slug) ?: AppRoute.Product(brand.slug, slug)

private fun BrandNews.route(brandSlug: String): AppRoute? =
    openingSlug?.let { AppRoute.Job(brandSlug, it) }
        ?: lessonSlug?.let { AppRoute.CompanyLesson(brandSlug, it) }
        ?: courseId?.let { AppRoute.CatalogCourse(it.toString()) }

@Composable
fun BrandNews.headline(): String = if (openingSlug == null) title else stringResource(R.string.brands_new_job, title)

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
        leading = { CompanyMark(brand.mark, size = ROW_PICTURE_SIZE) },
        leadingIsGlyph = false,
        supporting = listRowDescription(brand.news?.headline()),
        // At the row's end at any text size, where a value would move under the words.
        trailing = if (brand.isNew) ({ NewMark() }) else null,
        chevron = true,
    )
}

/** Something from a brand the learner hasn't opened yet. */
@Composable
fun NewMark() {
    val spoken = stringResource(R.string.brands_new)
    Box(
        Modifier
            .size(8.dp * glyphScale())
            .background(MaterialTheme.colorScheme.tertiary, CircleShape)
            .semantics { contentDescription = spoken },
    )
}
