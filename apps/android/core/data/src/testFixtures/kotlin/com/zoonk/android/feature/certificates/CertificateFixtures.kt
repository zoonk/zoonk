package com.zoonk.android.feature.certificates

import com.zoonk.api.models.CertificateImageUrls
import com.zoonk.api.models.OwnedCertificate
import kotlinx.datetime.LocalDate
import java.net.URI
import kotlin.time.Instant

fun ownedCertificate(
    code: String = "K7QF2M9XHD4P",
    title: String = "Python",
    minutes: Long? = 240,
    locked: Boolean = false,
    shownAt: Instant? = null,
): OwnedCertificate {
    val picture = "https://www.zoonk.com/en/c/$code/image"
    return OwnedCertificate(
        audience = null,
        canDo = emptyList(),
        category = null,
        code = code,
        completedOn = LocalDate(2026, 11, 3),
        courseId = null,
        courseLevel = null,
        kind = OwnedCertificate.Kind.COURSE,
        language = "en",
        lessonsStudied = 12,
        lessonsTestedOut = 0,
        level = null,
        minutes = minutes,
        recipientName = "Ana Souza",
        targetLanguage = null,
        title = title,
        topics = emptyList(),
        locked = locked,
        shownAt = shownAt,
        imageUrls =
            CertificateImageUrls(
                link = URI("$picture/link.png"),
                post = URI("$picture/post.png"),
                print = URI("$picture/print.png"),
                screen = URI("$picture/screen.png"),
            ),
        linkedInUrl = URI("https://www.linkedin.com/profile/add"),
        url = URI("https://www.zoonk.com/c/$code"),
    )
}
