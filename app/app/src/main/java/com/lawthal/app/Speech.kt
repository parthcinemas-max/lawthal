package com.lawthal.app

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.lawthal.app.data.Article
import com.lawthal.app.data.Prefs
import java.util.Locale

/** Listen: reads a piece aloud with the phone's own text-to-speech engine (on-device; nothing is uploaded). */
object Speech {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var chunks: List<String> = emptyList()
    var slug by mutableStateOf<String?>(null); private set
    var playing by mutableStateOf(false); private set
    var index by mutableStateOf(0); private set
    var unavailable by mutableStateOf(false); private set
    val total get() = chunks.size

    private fun engine(context: Context, then: () -> Unit) {
        tts?.let { if (ready) then(); return }
        tts = TextToSpeech(context.applicationContext) { status ->
            ready = status == TextToSpeech.SUCCESS
            if (!ready) { unavailable = true; return@TextToSpeech }
            val t = tts!!
            val lang = listOf(Locale("en", "IN"), Locale.UK, Locale.US).firstOrNull {
                t.isLanguageAvailable(it) >= TextToSpeech.LANG_AVAILABLE
            } ?: Locale.ENGLISH
            t.language = lang
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) {
                    val i = id?.toIntOrNull() ?: return
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        if (!playing) return@post
                        if (i + 1 < chunks.size) { index = i + 1; speakFrom(index) } else { playing = false; index = 0 }
                    }
                }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) {}
            })
            then()
        }
    }

    /** The words read aloud: the headline, the summary, then the analysis. Citation numbers are not read. */
    private fun script(a: Article): List<String> = buildList {
        add(a.title); add(a.dek)
        a.sections.forEach { s -> add(s.heading); s.paragraphs.forEach { p -> add(p.joinToString(" ") { it.text }) } }
        add("Key points."); a.takeaways.forEach { add(it.joinToString(" ") { c -> c.text }) }
        if (a.forCorporates.isNotEmpty()) { add("For corporates."); add(a.forCorporates.joinToString(" ") { it.text }) }
        add("This analysis is for information and education. It is not legal advice.")
    }

    fun toggle(context: Context, a: Article) {
        if (slug == a.slug && playing) { pause(); return }
        engine(context) {
            if (slug != a.slug) { chunks = script(a); index = 0; slug = a.slug }
            playing = true
            speakFrom(index)
        }
    }

    private fun speakFrom(i: Int) {
        val t = tts ?: return
        t.setSpeechRate(Prefs.speechRate)
        t.speak(chunks[i], TextToSpeech.QUEUE_FLUSH, null, i.toString())
    }

    fun pause() { playing = false; tts?.stop() }
    fun skip(by: Int) {
        if (chunks.isEmpty()) return
        index = (index + by).coerceIn(0, chunks.size - 1)
        if (playing) speakFrom(index)
    }
    fun stop() { pause(); slug = null; index = 0; chunks = emptyList() }
    fun shutdown() { stop(); tts?.shutdown(); tts = null; ready = false }
}
