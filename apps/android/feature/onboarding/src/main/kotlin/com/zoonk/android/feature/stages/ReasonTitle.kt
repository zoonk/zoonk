package com.zoonk.android.feature.stages

import com.zoonk.android.R

internal fun reasonTitleResource(reason: String): Int? =
    when (reason) {
        "travel" -> R.string.onboarding_reason_travel
        "talk" -> R.string.onboarding_reason_talk
        "work" -> R.string.onboarding_reason_work
        "fluent" -> R.string.onboarding_reason_fluent
        "certificate" -> R.string.onboarding_reason_certificate
        "other" -> R.string.onboarding_something_else
        else -> null
    }
