package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.AskForCodeByAddressInput
import com.zoonk.schools.api.models.AskForFamilyCodeInput
import com.zoonk.schools.api.models.EmailCodeSessionRequest
import com.zoonk.schools.api.models.EmailSignInCodeRequest
import com.zoonk.schools.api.models.FindClassInput
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.api.models.ProveSecondStepInput
import com.zoonk.schools.api.models.SignInFamilyByAddressInput
import com.zoonk.schools.api.models.SignInFamilyInput
import com.zoonk.schools.api.models.SignInWithPicturesInput
import com.zoonk.schools.api.models.SignInWithScanInput
import kotlinx.serialization.Serializable
import java.util.UUID

/** What a family's code was asked for by, which it then opens nothing without. */
@Serializable
sealed interface FamilyProof {
    /** What a message's address holds. */
    @Serializable
    data class Link(
        val link: String,
    ) : FamilyProof

    /** The phone or email they typed. Each time somebody starts has an id of its own, so nobody else's guesses use up their code. */
    @Serializable
    data class Address(
        val address: String,
        val attemptId: String = UUID.randomUUID().toString(),
    ) : FamilyProof
}

/**
 * How each of the three gets in: a grown-up with a code we email to their Zoonk account, a student with their card or their
 * class's code and what's theirs, a family with the code sent to the phone or email the school has. Each throws [ApiException].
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

    /** Whether a family's code can go to a phone, or only to an email. */
    suspend fun takesPhones(): Boolean

    /** Where a message's link sent the code, partly hidden. For an address they typed, null: nobody hears whether a school has it. */
    suspend fun familyCode(proof: FamilyProof): String?

    /**
     * Null when the children joined the account in [session]. Somebody signed in here is refused with `adultSignedIn` until they
     * say, with [joinsAccount], that the account is theirs.
     */
    suspend fun family(
        proof: FamilyProof,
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

    override suspend fun takesPhones(): Boolean = api.ask(null) { tasks.seeFamilyDoor(NOTHING_SENT) }.data.takesPhones

    override suspend fun familyCode(proof: FamilyProof): String? =
        when (proof) {
            is FamilyProof.Link -> {
                api.ask(null) { tasks.askForFamilyCode(AskForFamilyCodeInput(proof.link)) }.data.sentTo
            }

            is FamilyProof.Address -> {
                val sent = AskForCodeByAddressInput(address = proof.address, attemptId = UUID.fromString(proof.attemptId))
                api.ask(null) { tasks.askForCodeByAddress(sent) }
                null
            }
        }

    override suspend fun family(
        proof: FamilyProof,
        code: String,
        session: AuthenticatedSession?,
        joinsAccount: Boolean,
    ): NewSession? {
        val started =
            when (proof) {
                is FamilyProof.Link -> {
                    val sent = SignInFamilyInput(code = code, joinsAccount = joinsAccount, link = proof.link)
                    api.ask(session) { tasks.signInFamily(sent) }.data.session
                }

                is FamilyProof.Address -> {
                    val sent =
                        SignInFamilyByAddressInput(
                            address = proof.address,
                            attemptId = UUID.fromString(proof.attemptId),
                            code = code,
                            joinsAccount = joinsAccount,
                        )
                    api.ask(session) { tasks.signInFamilyByAddress(sent) }.data.session
                }
            }
        return started?.let { school(it.token, it.endsAt, sharedByClass = null) }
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
