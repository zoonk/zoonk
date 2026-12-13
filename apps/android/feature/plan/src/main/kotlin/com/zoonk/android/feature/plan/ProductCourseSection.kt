package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.label
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PlanProductCourse

@Composable
internal fun ProductCourseSection(
    product: PlanProductCourse,
    links: PlanLinks,
) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(product.release.label())
        if (product.chapters.isNotEmpty()) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                product.chapters.forEachIndexed { index, chapter ->
                    if (index > 0) ListDivider()
                    ListRow(
                        headline = { Text(chapter.title) },
                        supporting = { Text(stringResource(R.string.catalog_optional_chapter)) },
                        onClick = { links.chapter(chapter.chapterId.toString()) },
                        leading = { MarkIcon(R.drawable.ic_menu_book) },
                    )
                }
            }
        }
    }
}
