package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.PlanChange

/** The title alone, where a change shows in one line. */
@Composable
internal fun planChangeSentence(change: PlanChange): String = planChangeWords(change).title

/** Whom lessons are written for, as the catalog names it: one name everywhere. */
@Composable
internal fun audienceName(practitioner: Boolean): String =
    stringResource(if (practitioner) R.string.catalog_for_professionals else R.string.catalog_for_everyone)
