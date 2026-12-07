package com.zoonk.android.feature.country

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.GoalContentCountry

/** A country course's disclosure: "Content country: Portugal". */
@Composable
fun countryDisclosure(country: GoalContentCountry): String = stringResource(R.string.country_content_value, country.name)
