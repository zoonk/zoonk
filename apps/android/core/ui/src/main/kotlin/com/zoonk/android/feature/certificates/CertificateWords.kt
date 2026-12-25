package com.zoonk.android.feature.certificates

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.OwnedCertificate
import com.zoonk.api.models.OwnedCertificateFacts
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate
import kotlin.math.roundToInt

enum class CertificateKind { Course, LanguageLevel }

/**
 * What names a certificate, the same in a completion's facts and in the learner's list, so the
 * award moment can say what was earned, and show it locked, before the list with its pictures
 * arrives. [courseLevel] is the API's value of the course level it certifies, null for a whole plan.
 * [audience] is whom the course is written for, which decides what its first level is called.
 */
@Immutable
data class CertificateName(
    val code: String,
    val kind: CertificateKind,
    val title: String?,
    val courseLevel: String?,
    val audience: String?,
    val targetLanguage: String?,
    val level: String?,
    val completedOn: LocalDate,
    val locked: Boolean,
)

val OwnedCertificate.naming: CertificateName
    get() =
        CertificateName(
            code,
            kindOf(kind.value),
            title,
            courseLevel?.value,
            audience?.value,
            targetLanguage,
            level?.value,
            completedOn,
            locked,
        )

val OwnedCertificateFacts.naming: CertificateName
    get() =
        CertificateName(
            code,
            kindOf(kind.value),
            title,
            courseLevel?.value,
            audience?.value,
            targetLanguage,
            level?.value,
            completedOn,
            locked,
        )

private fun kindOf(value: String) = if (value == "languageLevel") CertificateKind.LanguageLevel else CertificateKind.Course

/** The language a level certifies, capitalized as a title: "Spanish", pt "Espanhol". */
@Composable
@ReadOnlyComposable
fun CertificateName.languageWord(): String {
    val locale = currentLocale()
    return targetLanguage?.let { languageName(it, locale).replaceFirstChar { first -> first.titlecase(locale) } }.orEmpty()
}

/** The course level it certifies, as the course names it; null for a whole plan and for a language level. */
@Composable
@ReadOnlyComposable
fun CertificateName.levelWord(): String? = courseLevel?.takeIf { kind == CertificateKind.Course }?.let { courseLevelName(it, audience) }

@Composable
@ReadOnlyComposable
fun CertificateName.words(): String =
    when (kind) {
        CertificateKind.Course -> {
            levelWord()?.let { stringResource(R.string.certificates_course_level, title.orEmpty(), it) }
                ?: title.orEmpty()
        }

        CertificateKind.LanguageLevel -> {
            stringResource(R.string.certificates_language_level, languageWord(), level.orEmpty())
        }
    }

/** A list row's name: a course level's certificate leaves its level to [rowLine]. */
@Composable
@ReadOnlyComposable
fun CertificateName.rowName(): String = if (kind == CertificateKind.Course && courseLevel != null) title.orEmpty() else words()

/** A list row's line: "Beginner · November 3, 2026", or the date alone. */
@Composable
@ReadOnlyComposable
fun CertificateName.rowLine(): String {
    val date = formatDate(completedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear)
    return levelWord()?.let { factsLine(it, date) } ?: date
}

/** Main's `useCertificateSentence`: the certificate page's headline, which a reader checks. */
@Composable
@ReadOnlyComposable
fun OwnedCertificate.sentence(): String {
    val recipient = recipientName
    val level = level?.value.orEmpty()
    return when {
        naming.kind == CertificateKind.LanguageLevel && recipient != null -> {
            stringResource(R.string.certificates_alt_level, recipient, level, naming.languageWord())
        }

        naming.kind == CertificateKind.LanguageLevel -> {
            stringResource(R.string.certificates_level_on_zoonk, level, naming.languageWord())
        }

        recipient != null -> {
            stringResource(R.string.certificates_alt_course, recipient, naming.words())
        }

        else -> {
            stringResource(R.string.certificates_course_on_zoonk, naming.words())
        }
    }
}

/** What the picture says, for TalkBack: the page's headline and the day it was earned. */
@Composable
@ReadOnlyComposable
fun OwnedCertificate.pictureLabel(): String {
    val day = formatDate(completedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear)
    return stringResource(R.string.certificates_alt_dated, sentence(), day)
}

/** The text a share suggests, as Main words it: lessons studied, never lessons skipped, and the study time only when known. */
@Composable
@ReadOnlyComposable
fun OwnedCertificate.caption(): String {
    val locale = currentLocale()
    val level = level?.value.orEmpty()
    val name = naming.words()
    return when (naming.kind) {
        CertificateKind.Course -> {
            val studied = (lessonsStudied ?: 0).toInt()
            val studyMinutes = minutes?.toInt()?.takeIf { it > 0 }
            if (studied == 0) {
                return stringResource(R.string.certificates_caption_course_tested_out, name)
            }
            val lessons = pluralStringResource(R.plurals.certificates_lessons, studied, formatNumber(studied.toDouble(), locale))
            when {
                studyMinutes == null -> {
                    stringResource(R.string.certificates_caption_course, name, lessons)
                }

                studyMinutes < MINUTES_PER_HOUR -> {
                    pluralStringResource(
                        R.plurals.certificates_caption_course_minutes,
                        studyMinutes,
                        name,
                        lessons,
                        studyMinutes,
                    )
                }

                else -> {
                    val hours = (studyMinutes / MINUTES_PER_HOUR.toDouble()).roundToInt()
                    pluralStringResource(R.plurals.certificates_caption_course_hours, hours, name, lessons, hours)
                }
            }
        }

        CertificateKind.LanguageLevel -> {
            stringResource(R.string.certificates_caption_level, level, naming.languageWord())
        }
    }
}

/** Main's download name, "Ana Souza - Quantum physics from scratch - Zoonk.png", safe as a file name. */
@Composable
@ReadOnlyComposable
fun OwnedCertificate.fileName(): String = pictureFileName(listOfNotNull(recipientName, naming.words(), stringResource(R.string.app_name)))

/** Android's file names hold 255 bytes, and a CJK letter takes three, so the name is cut by bytes, whole letters only. */
internal fun pictureFileName(parts: List<String>): String {
    val name = parts.joinToString(" - ").replace(UNSAFE_FILE_CHARACTERS, " ")
    var end = 0
    var bytes = 0
    while (end < name.length) {
        val next = name.offsetByCodePoints(end, 1)
        bytes += name.substring(end, next).encodeToByteArray().size
        if (bytes > MAX_FILE_NAME_BYTES) break
        end = next
    }
    return name.substring(0, end).trimEnd() + ".png"
}

/** Main's credential id, in groups of four: "K7QF-2M9X-HD4P". */
fun formatCertificateCode(code: String): String = code.chunked(CODE_GROUP).joinToString("-")

/** Main's `normalizeCertificateCode`: any case, with dashes or spaces, I or L for 1 and O for 0. */
fun normalizeCertificateCode(input: String): String =
    input
        .uppercase()
        .replace(Regex("[\\s-]"), "")
        .replace(Regex("[IL]"), "1")
        .replace("O", "0")

private const val MINUTES_PER_HOUR = 60
private const val CODE_GROUP = 4
private const val MAX_FILE_NAME_BYTES = 200
private val UNSAFE_FILE_CHARACTERS = Regex("[\\\\/:*?\"<>|\\p{Cc}]")
