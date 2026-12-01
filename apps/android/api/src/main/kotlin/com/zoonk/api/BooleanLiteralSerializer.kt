package com.zoonk.api

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder

internal object TrueLiteralSerializer : BooleanLiteralSerializer(true)

internal object FalseLiteralSerializer : BooleanLiteralSerializer(false)

internal abstract class BooleanLiteralSerializer(
    private val literal: Boolean,
) : KSerializer<Boolean> {
    override val descriptor = Boolean.serializer().descriptor

    override fun deserialize(decoder: Decoder): Boolean = checkLiteral(decoder.decodeBoolean())

    override fun serialize(
        encoder: Encoder,
        value: Boolean,
    ) {
        encoder.encodeBoolean(checkLiteral(value))
    }

    private fun checkLiteral(value: Boolean): Boolean {
        if (value != literal) throw SerializationException("Expected boolean literal $literal")
        return value
    }
}
