package com.zoonk.android.feature.catalog

import android.net.Uri
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.shareLink
import com.zoonk.api.models.CourseResource

@Composable
internal fun ShareButton(
    url: String,
    title: String?,
) {
    val context = LocalContext.current
    IconButton(onClick = { context.shareLink(url, title) }) {
        Icon(painterResource(R.drawable.ic_share), contentDescription = stringResource(R.string.catalog_share))
    }
}

/** Main's page for the course, or for a chapter or a lesson in it; null for a learner's private course, which has none. */
internal fun CourseResource.shareUrl(
    chapterSlug: String? = null,
    lessonSlug: String? = null,
): String? {
    val brandSlug = organization?.slug ?: return null
    val path =
        listOf("b", brandSlug, "c", slug) +
            listOfNotNull(chapterSlug).flatMap { listOf("ch", it) } +
            listOfNotNull(lessonSlug).flatMap { listOf("l", it) }

    return AppLink.shareUrl(path.joinToString("/", prefix = "/", transform = Uri::encode))
}
