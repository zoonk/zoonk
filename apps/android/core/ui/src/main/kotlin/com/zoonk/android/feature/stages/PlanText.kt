package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/** A day of the plan as written ("Nov 3"). Words in a date's place ("Won", "Day 3") aren't [date], so they keep the text face. */
data class PlanDateWords(
    val text: String,
    val date: Boolean = false,
)

/** Main's `usePathStageName`: a stage by its number. */
@Composable
fun stageName(number: Long): String = stringResource(R.string.plan_stage_number, number)
