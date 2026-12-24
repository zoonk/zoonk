package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.AskForFamilyCodeInput
import com.zoonk.schools.api.models.EmailCodeSessionRequest
import com.zoonk.schools.api.models.EmailSignInCodeRequest
import com.zoonk.schools.api.models.FindClassInput
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.api.models.ProveSecondStepInput
import com.zoonk.schools.api.models.SignInFamilyInput
import com.zoonk.schools.api.models.SignInWithPicturesInput
import com.zoonk.schools.api.models.SignInWithScanInput

/**
 * How each of the three gets in: a grown-up with a code we email to their Zoonk account, a student with their card or their
 * class's code and what's theirs, a family with the code sent to the phone or address the school's message went to. Each throws
 * [ApiException].
 */
interface WaysIn {
    suspend fun emailCode(email: String)

    suspend fun account(
        email: String,
        code: String,
    ): NewSession

    suspend fun findClass(code: String): FindClassOutput

    /** [given] is a child's pictures by name, in order, or the code on an older student's card. Null [isShared] asks. */
    suspend fun number(
        classCode: String,
        number: Long,
        given: String,
        isShared: Boolean?,
    ): NewSession

    /** [link] is what the square on their card holds. */
    suspend fun card(
        link: String,
        isShared: Boolean?,
    ): NewSession

    /** Where the code went, partly hidden. */
    suspend fun familyCode(link: String): String

    /**
     * Null when the children joined the account in [session]. Somebody signed in here is refused with `adultSignedIn` until they
     * say, with [joinsAccount], that the account is theirs.
     */
    suspend fun family(
        link: String,
        code: String,
        session: AuthenticatedSession?,
        joinsAccount: Boolean,
    ): NewSession?

    /** The address the second step's code went to. */
    suspend fun secondStepCode(session: AuthenticatedSession): String

    suspend fun proveSecondStep(
        session: AuthenticatedSession,
        code: String,
    )
}

class LiveWaysIn(
    private val api: SchoolsClients,
) : WaysIn {
    override suspend fun emailCode(email: String) {
        api.ask(null) { account.createEmailSignInCode(EmailSignInCodeRequest(email)) }
    }

    override suspend fun account(
        email: String,
        code: String,
    ): NewSession {
        val answer = api.ask(null) { account.createEmailCodeSession(EmailCodeSessionRequest(code = code, email = email)) }
        return NewSession(answer.token, SessionKind.Account)
    }

    override suspend fun findClass(code: String): FindClassOutput = api.ask(null) { tasks.findClass(FindClassInput(code)) }.data

    override suspend fun number(
        classCode: String,
        number: Long,
        given: String,
        isShared: Boolean?,
    ): NewSession {
        val sent = SignInWithPicturesInput(classCode = classCode, given = given, isSharedDevice = isShared, number = number)
        val session = api.ask(null) { tasks.signInWithPictures(sent) }.data
        return school(session.token, session.endsAt, classCode.takeIf { isShared != false })
    }

    override suspend fun card(
        link: String,
        isShared: Boolean?,
    ): NewSession {
        val session = api.ask(null) { tasks.signInWithScan(SignInWithScanInput(isSharedDevice = isShared, link = link)) }.data
        return school(session.token, session.endsAt, session.classCode?.takeIf { isShared != false })
    }

    override suspend fun familyCode(link: String): String =
        api.ask(null) { tasks.askForFamilyCode(AskForFamilyCodeInput(link)) }.data.sentTo

    override suspend fun family(
        link: String,
        code: String,
        session: AuthenticatedSession?,
        joinsAccount: Boolean,
    ): NewSession? {
        val sent = SignInFamilyInput(code = code, joinsAccount = joinsAccount, link = link)
        val started = api.ask(session) { tasks.signInFamily(sent) }.data.session ?: return null
        return school(started.token, started.endsAt, sharedByClass = null)
    }

    override suspend fun secondStepCode(session: AuthenticatedSession): String =
        api.ask(session) { tasks.sendSecondStepCode(NOTHING_SENT) }.data.email

    override suspend fun proveSecondStep(
        session: AuthenticatedSession,
        code: String,
    ) {
        api.ask(session) { tasks.proveSecondStep(ProveSecondStepInput(code)) }
    }

    private fun school(
        token: String,
        endsAt: kotlin.time.Instant,
        sharedByClass: String?,
    ) = NewSession(token, SessionKind.School, endsAt.toEpochMilliseconds(), sharedByClass)
}
