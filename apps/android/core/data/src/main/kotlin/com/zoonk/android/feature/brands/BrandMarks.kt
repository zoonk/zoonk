package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequestCompany
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.NamedOpeningCompany
import com.zoonk.api.models.SharedCompany

val BrandSummary.mark get() = BrandMark(name, logo, color, domain)

val BrandProfile.mark get() = BrandMark(name, logo, color, domain)

val FollowedBrand.mark get() = BrandMark(name, logo, color, domain)

val LearnerSummaryCompany.mark get() = BrandMark(name, logo, color)

val BrandRequestCompany.mark get() = BrandMark(name, logo, color, website = domain)

val NamedOpeningCompany.mark get() = BrandMark(name, logo, color, website = domain)

val SharedCompany.mark get() = BrandMark(name, logo, color)
