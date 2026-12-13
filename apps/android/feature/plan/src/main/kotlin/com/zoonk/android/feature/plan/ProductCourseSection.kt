package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PlanProductCourse
import com.zoonk.api.models.ReleaseChapter

@Composable
internal fun ProductCourseSection(
    product: PlanProductCourse,
    links: PlanLinks,
) {
    val more = product.chapters.size - 1
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        OptionalChapterRow(product.chapters.first(), links)
        if (more > 0) {
            QuietDisclosure(pluralStringResource(R.plurals.plan_more_chapters, more, more)) {
                product.chapters.drop(1).forEach { chapter ->
                    ListDivider()
                    OptionalChapterRow(chapter, links)
                }
            }
        }
    }
}

@Composable
private fun OptionalChapterRow(
    chapter: ReleaseChapter,
    links: PlanLinks,
) {
    ListRow(
        headline = { Text(chapter.title) },
        supporting = { Text(stringResource(R.string.catalog_optional_chapter)) },
        onClick = { links.chapter(chapter.chapterId.toString()) },
        leading = { MarkIcon(R.drawable.ic_menu_book) },
    )
}
