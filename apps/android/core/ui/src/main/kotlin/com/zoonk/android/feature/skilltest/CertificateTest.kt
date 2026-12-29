package com.zoonk.android.feature.skilltest

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.OwnedCertificateFacts
import com.zoonk.api.models.SkillTestTarget

/**
 * The test of the level a certificate is for, until it's passed; null for one no test is of. A language we have no voices
 * for has none, which only the server knows.
 */
@Composable
fun certificateTest(
    certificate: OwnedCertificateFacts,
    app: AppContainer,
): AppRoute.SkillTest? {
    val course = certificate.courseId
    val studied = certificate.courseLevel
    val language = certificate.targetLanguage
    val reached = certificate.level?.value
    return when {
        certificate.testedAt != null -> {
            null
        }

        course != null && studied != null -> {
            AppRoute.SkillTest(courseId = course.toString(), level = studied.value).takeIf { studied in TESTED_LEVELS }
        }

        language != null && reached != null -> {
            val appLanguage = currentLocale().language
            val tests by app.skillTests.options[remember(language, appLanguage) { SkillTestQuery(appLanguage, targetLanguage = language) }]
                .collectShown()
            val isOffered =
                tests.value?.options.orEmpty().any {
                    it.testedAt == null &&
                        (it.target as? SkillTestTarget.SkillTestTargetLanguageLevelValue)
                            ?.value
                            ?.level
                            ?.value == reached
                }
            AppRoute.SkillTest(targetLanguage = language, level = reached).takeIf { isOffered }
        }

        else -> {
            null
        }
    }
}

private val TESTED_LEVELS =
    setOf(
        OwnedCertificateFacts.CourseLevel.BEGINNER,
        OwnedCertificateFacts.CourseLevel.INTERMEDIATE,
        OwnedCertificateFacts.CourseLevel.ADVANCED,
    )
