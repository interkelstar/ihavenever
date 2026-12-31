package com.kelstar.ihne.service

import com.kelstar.ihne.model.Question
import com.kelstar.ihne.model.Room
import com.kelstar.ihne.repository.QuestionRepository
import com.kelstar.ihne.repository.RoomRepository
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.verify
import org.mockito.Mockito.`when`
import java.util.Optional

class QuestionServiceAiTest {

    private val questionRepository = mock(QuestionRepository::class.java)
    private val importService = mock(ImportService::class.java)
    private val roomRepository = mock(RoomRepository::class.java)
    private val geminiService = mock(GeminiService::class.java)

    private val service = QuestionService(questionRepository, importService, roomRepository, geminiService)

    @AfterEach
    fun clearProps() {
        System.clearProperty("gemini.enabled")
        System.clearProperty("ai.free-mode")
        System.clearProperty("ai.max-generations-per-room")
    }

    @Test
    fun `free mode allows unpaid room with zero custom questions and increments counter`() {
        val room = Room(123456, "ru")
        `when`(geminiService.isEnabled).thenReturn(true)
        `when`(geminiService.isFreeMode).thenReturn(true)
        `when`(geminiService.maxGenerationsPerRoom).thenReturn(3)
        `when`(roomRepository.findById(123456)).thenReturn(Optional.of(room))
        `when`(questionRepository.findAllByRoomCode(123456)).thenReturn(
            listOf(Question("старый ИИ вопрос", 123456, isPredefined = false, isAi = true))
        )
        `when`(geminiService.generateQuestions(emptyList(), "ru")).thenReturn(listOf("врал о возрасте", "врал о возрасте", "целовался в баре"))

        val result = service.generateAiQuestions(123456)

        assertThat(result.count).isEqualTo(2)
        assertThat(result.generationsUsed).isEqualTo(1)
        assertThat(result.generationsLimit).isEqualTo(3)
        assertThat(room.aiGenerationsCount).isEqualTo(1)
        verify(questionRepository).saveAll(
            listOf(
                Question("врал о возрасте", 123456, isPredefined = false, isAi = true),
                Question("целовался в баре", 123456, isPredefined = false, isAi = true),
            )
        )
        verify(roomRepository).save(room)
    }

    @Test
    fun `rejects generation once room reaches limit`() {
        val room = Room(123456, "ru").apply { aiGenerationsCount = 3 }
        `when`(geminiService.isEnabled).thenReturn(true)
        `when`(geminiService.isFreeMode).thenReturn(true)
        `when`(geminiService.maxGenerationsPerRoom).thenReturn(3)
        `when`(roomRepository.findById(123456)).thenReturn(Optional.of(room))

        assertThatThrownBy { service.generateAiQuestions(123456) }
            .isInstanceOf(AiGenerationLimitReachedException::class.java)
    }

    @Test
    fun `paid mode still rejects unpaid room`() {
        val room = Room(123456, "ru")
        `when`(geminiService.isEnabled).thenReturn(true)
        `when`(geminiService.isFreeMode).thenReturn(false)
        `when`(roomRepository.findById(123456)).thenReturn(Optional.of(room))

        assertThatThrownBy { service.generateAiQuestions(123456) }
            .isInstanceOf(RoomNotPaidException::class.java)
    }

    @Test
    fun `does not increment counter when all generated statements duplicate existing ones`() {
        val room = Room(123456, "ru")
        `when`(geminiService.isEnabled).thenReturn(true)
        `when`(geminiService.isFreeMode).thenReturn(true)
        `when`(geminiService.maxGenerationsPerRoom).thenReturn(3)
        `when`(roomRepository.findById(123456)).thenReturn(Optional.of(room))
        `when`(questionRepository.findAllByRoomCode(123456)).thenReturn(listOf(Question("врал о возрасте", 123456)))
        `when`(geminiService.generateQuestions(listOf("врал о возрасте"), "ru")).thenReturn(listOf("Врал о возрасте"))

        val result = service.generateAiQuestions(123456)

        assertThat(result.count).isEqualTo(0)
        assertThat(result.generationsUsed).isEqualTo(0)
        assertThat(room.aiGenerationsCount).isEqualTo(0)
    }
}
