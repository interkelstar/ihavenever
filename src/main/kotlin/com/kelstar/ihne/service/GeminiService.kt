package com.kelstar.ihne.service

import com.fasterxml.jackson.databind.ObjectMapper
import com.google.auth.oauth2.GoogleCredentials
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpEntity
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.client.SimpleClientHttpRequestFactory
import org.springframework.stereotype.Service
import org.springframework.web.client.RestClientException
import org.springframework.web.client.RestTemplate
import java.io.IOException
import java.net.URI

@Service
class GeminiService(
    @Value("\${gemini.project-id:ihne-294517}") private val projectId: String
) {
    private val objectMapper = ObjectMapper()

    @Volatile
    private var cachedCredentials: GoogleCredentials? = null

    /**
     * Lazily resolved and cached on first [generate] call - never in the constructor or a
     * field initializer. The app is CRaC-checkpointed at build time inside a container with
     * no Application Default Credentials available, so calling
     * [GoogleCredentials.getApplicationDefault] eagerly would throw during bean creation and
     * kill the checkpoint. At runtime ADC resolves differently depending on where the restored
     * instance actually runs: on Cloud Run it's the metadata server, locally it's whatever
     * `gcloud auth application-default login` left on disk. [GoogleCredentials] caches the
     * access token internally, so refreshing on every call is cheap once a token is cached.
     */
    private fun credentials(): GoogleCredentials {
        cachedCredentials?.let { return it }
        synchronized(this) {
            cachedCredentials?.let { return it }
            val resolved = try {
                GoogleCredentials.getApplicationDefault()
                    .createScoped("https://www.googleapis.com/auth/cloud-platform")
            } catch (e: IOException) {
                throw AiGenerationDisabledException()
            }
            cachedCredentials = resolved
            return resolved
        }
    }

    // A hung Gemini call must not tie up a request thread forever: bound both connect and
    // read time explicitly (RestTemplate has no timeout by default).
    private val restTemplate = RestTemplate(
        SimpleClientHttpRequestFactory().apply {
            setConnectTimeout(10_000)
            setReadTimeout(60_000)
        }
    )

    val isEnabled: Boolean
        get() = resolveProp("GEMINI_ENABLED", "gemini.enabled")?.toBoolean() ?: false

    val isFreeMode: Boolean
        get() = resolveProp("AI_FREE_MODE", "ai.free-mode")?.toBoolean() ?: false

    val maxGenerationsPerRoom: Int
        get() = resolveProp("AI_MAX_GENERATIONS_PER_ROOM", "ai.max-generations-per-room")?.toIntOrNull() ?: 3

    private fun resolveProp(envKey: String, sysPropKey: String): String? =
        System.getProperty(sysPropKey)?.takeIf { it.isNotBlank() }
            ?: System.getenv(envKey)?.takeIf { it.isNotBlank() }

    /**
     * Composition used by [QuestionService]: build the default prompt from the room's own
     * custom questions, then generate. Public behavior unchanged from before the refactor.
     */
    fun generateQuestions(customQuestions: List<String>, language: String): List<String> =
        generate(buildPrompt(customQuestions, language))

    fun buildPrompt(seedQuestions: List<String>, language: String): String {
        val seedSection = if (seedQuestions.isEmpty()) {
            """
            There are no custom player statements in this room yet, so write a sharp, funny, unfiltered mix (~60% bold/embarrassing real-life and dating confessions, mildly toxic or teasing; ~40% genuinely spicy/flirty 18+ experiences — hookups, exes, nudes, crushes on friends, awkward sex moments, wild drunk nights).
            Match the direct, unapologetic register of real adult player cards like:
            - wanted to hook up with someone in this room
            - faked an orgasm
            - snooped through a partner's phone
            - ghosted someone right after sleeping together
            - drunk-texted an ex and regretted it the next morning
            """.trimIndent()
        } else {
            """
            Here are custom statements the players already entered in this room:
            ${seedQuestions.joinToString("\n") { "- $it" }}

            Catch the group's exact vibe, inside jokes, mentioned names, jobs/hobbies, and spice level. If the statements mention specific people's names, places, jobs, or inside jokes, you MUST explicitly weave them into 4-6 of the 20 new cards in playful, teasing, completely new scenarios (don't skip mentioned names!), while keeping the remaining cards varied and matching their 18+ energy. Every statement must be completely new — do not reword or repeat the examples above.
            """.trimIndent()
        }
        return """
            You are writing cards for an adult (18+) "Never Have I Ever" drinking game played by close friends.
            $seedSection

            Style rules:
            - ${languageInstruction(language)} Use natural, colloquial native phrasing — never translate English idioms literally.
            - Keep every card short, concrete, and punchy (one line each, no markdown formatting).
            - Zero wholesome, childish, or corporate icebreaker fluff (no "forgot someone's name", "stole office stationery", "wore mismatched socks", "reused a tea bag").
            - Generate exactly 20 completely new statements. Output strictly 20 plain lines, one per line, starting directly with the action — NO prefix ("Never have I ever" / "Я никогда не" / "Я ніколи не" / "Nigdy nie"), no numbering, no bullets, no quotes, and no intro/outro text.
        """.trimIndent()
    }

    private fun languageInstruction(language: String): String = when (language.lowercase()) {
        "ru" -> "Write the statements in Russian (ru) as a direct grammatical continuation of the game header (lowercase, masculine past-tense verb first, e.g. \"целовался с кем-то из этой комнаты\", no trailing period)."
        "en" -> "Write the statements in English (en) as a direct grammatical continuation of the game header (lowercase, past participle first, e.g. \"drunk-texted an ex\", no trailing period)."
        "uk" -> "Write the statements in Ukrainian (uk) as a direct grammatical continuation of the game header (lowercase, masculine past-tense verb first, e.g. \"цілувався з кимось із цієї кімнати\", no trailing period)."
        "pl" -> "Write the statements in Polish (pl) as a direct grammatical continuation of the game header (lowercase, 1st-person past-tense verb first, e.g. \"całowałem się z kimś z tego pokoju\", no trailing period)."
        else -> "Write the statements in the language of the room: ${language.lowercase()}."
    }

    fun generate(prompt: String): List<String> {
        val creds = credentials()
        // Token refresh is an HTTP round-trip (metadata server / OAuth endpoint), so a failure
        // here is a runtime request failure - map it to the same 502 as a failed Gemini call,
        // not an unhandled 500.
        val accessToken = try {
            creds.refreshIfExpired()
            creds.accessToken.tokenValue
        } catch (e: IOException) {
            throw GeminiRequestException("Failed to obtain Vertex AI access token: ${e.message}")
        }

        val url = "https://aiplatform.googleapis.com/v1/projects/$projectId/locations/global/publishers/google/models/gemini-2.5-flash:generateContent"

        val headers = HttpHeaders().apply {
            contentType = MediaType.APPLICATION_JSON
            setBearerAuth(accessToken)
        }

        // Unlike the AI-Studio endpoint, Vertex AI rejects contents without an explicit role
        // ("Please use a valid role: user, model").
        val requestBody = mapOf(
            "contents" to listOf(
                mapOf(
                    "role" to "user",
                    "parts" to listOf(
                        mapOf("text" to prompt)
                    )
                )
            ),
            "generationConfig" to mapOf(
                "thinkingConfig" to mapOf("thinkingBudget" to 512)
            )
        )

        val entity = HttpEntity(objectMapper.writeValueAsString(requestBody), headers)

        val responseStr = try {
            restTemplate.postForObject(URI(url), entity, String::class.java)
        } catch (e: RestClientException) {
            throw GeminiRequestException("Gemini request failed: ${e.message}")
        } ?: throw GeminiRequestException("Gemini API returned an empty response")

        return parseGeneratedQuestions(responseStr)
    }

    /**
     * Extracted from [generate] so response parsing is unit-testable with a canned JSON
     * string, without needing an HTTP framework or a live Gemini call.
     */
    internal fun parseGeneratedQuestions(responseStr: String): List<String> {
        val rootNode = objectMapper.readTree(responseStr)
        val textResponse = rootNode.path("candidates")
            .path(0)
            .path("content")
            .path("parts")
            .path(0)
            .path("text")
            .asText()

        return textResponse.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .map { cleanQuestion(it) }
            .take(20)
    }

    private fun cleanQuestion(raw: String): String {
        return raw.replace(Regex("^[-*•0-9.\\s]+"), "")
            .replace(Regex("^['\"«]+"), "")
            .replace(Regex("['\"»]+$"), "")
            .replace(Regex("^(я никогда не|я ніколи не|never have i ever|nigdy nie)[\\s.…,:—-]+", RegexOption.IGNORE_CASE), "")
            .replace("*", "")
            .trimEnd('.')
            .trim()
    }
}
