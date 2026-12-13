package com.zoonk.android.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.CourseRelease

@Composable
@ReadOnlyComposable
fun CourseRelease.label(): String = stringResource(if (isPinned) R.string.catalog_release_pinned else R.string.catalog_release, name)
