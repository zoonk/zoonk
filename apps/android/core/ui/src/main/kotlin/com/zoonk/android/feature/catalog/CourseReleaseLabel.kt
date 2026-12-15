package com.zoonk.android.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.CourseRelease

@Composable
@ReadOnlyComposable
fun CourseRelease.label(title: String? = null): String =
    when {
        isPinned && title == name -> stringResource(R.string.catalog_this_version_only)
        isPinned -> stringResource(R.string.catalog_release_pinned, name)
        else -> stringResource(R.string.catalog_release, name)
    }
