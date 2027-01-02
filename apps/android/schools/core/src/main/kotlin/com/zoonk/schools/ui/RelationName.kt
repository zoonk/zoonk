package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.schools.R

/** Who an adult is to a child. Anything a school wrote in its own words stays in them. */
@Composable
fun relationName(relation: String): String =
    when (relation) {
        "aunt" -> stringResource(R.string.school_relation_aunt)
        "father" -> stringResource(R.string.school_relation_father)
        "grandfather" -> stringResource(R.string.school_relation_grandfather)
        "grandmother" -> stringResource(R.string.school_relation_grandmother)
        "guardian" -> stringResource(R.string.school_relation_guardian)
        "mother" -> stringResource(R.string.school_relation_mother)
        "uncle" -> stringResource(R.string.school_relation_uncle)
        else -> relation
    }
