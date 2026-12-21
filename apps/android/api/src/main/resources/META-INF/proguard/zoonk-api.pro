# ApiServices finds each request's and answer's serializer from its type at run time, which R8 can't follow. A model the
# app never reads, such as an answer it ignores, would lose its serializer, and its request would fail before it's sent.
-keep,allowobfuscation @kotlinx.serialization.Serializable class com.zoonk.api.models.**
