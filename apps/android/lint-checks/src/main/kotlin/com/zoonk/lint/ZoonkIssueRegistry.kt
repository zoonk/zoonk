package com.zoonk.lint

import com.android.tools.lint.client.api.IssueRegistry
import com.android.tools.lint.client.api.Vendor
import com.android.tools.lint.detector.api.CURRENT_API
import com.android.tools.lint.detector.api.Issue

class ZoonkIssueRegistry : IssueRegistry() {
    override val api: Int = CURRENT_API
    override val minApi: Int = CURRENT_API
    override val issues: List<Issue> =
        listOf(
            CentralizedFormattingDetector.ISSUE,
            DeviceRegexDetector.ISSUE,
            HardcodedComposeTextDetector.ISSUE,
            ImplicitLocaleFormatDetector.ISSUE,
            InlineContentAlternateTextDetector.ISSUE,
            LoudOtherActionDetector.ISSUE,
            MainActionInPageDetector.ISSUE,
            MaterialComponentDetector.BUTTON,
            MaterialComponentDetector.TEXT_FIELD,
            MaterialComponentDetector.LIST_ITEM,
            MaterialComponentDetector.CARD,
            MaterialWindowAdaptiveInfoDetector.ISSUE,
            UnwatchedSavedStateDetector.ISSUE,
        )
    override val vendor: Vendor = Vendor(vendorName = "Zoonk", identifier = "com.zoonk.lint")
}
