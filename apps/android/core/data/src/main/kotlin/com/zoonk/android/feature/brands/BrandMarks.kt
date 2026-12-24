package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandKind
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequestCompany
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowableBrand
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.NamedOpeningCompany
import com.zoonk.api.models.SharedCompany

/** It runs its own page and takes requests there. A kind this build doesn't know may not, so its mark keeps quiet letters. */
val BrandKind.isCompany: Boolean get() = this == BrandKind.COMPANY

/** Zoonk wrote its page. Said of no other kind, one this build doesn't know included. */
val BrandKind.isByZoonk: Boolean get() = this == BrandKind.ZOONK

val BrandSummary.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val BrandProfile.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val FollowedBrand.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val FollowableBrand.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val LearnerSummaryCompany.mark get() = BrandMark(name, logo, color)

val BrandRequestCompany.mark get() = BrandMark(name, logo, color, website = domain)

val NamedOpeningCompany.mark get() = BrandMark(name, logo, color, website = domain)

val SharedCompany.mark get() = BrandMark(name, logo, color)
