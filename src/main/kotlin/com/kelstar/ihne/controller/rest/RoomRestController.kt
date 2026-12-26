package com.kelstar.ihne.controller.rest

import com.kelstar.ihne.model.ImportParametersDto
import com.kelstar.ihne.model.Room
import com.kelstar.ihne.model.RoomDto
import com.kelstar.ihne.service.GeminiService
import com.kelstar.ihne.service.QuestionService
import com.kelstar.ihne.service.RoomNotFoundException
import com.kelstar.ihne.service.RoomService
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException


@RestController
@RequestMapping("/api/v1/room")
class RoomRestController(
    private val questionService: QuestionService,
    private val roomService: RoomService,
    private val geminiService: GeminiService
) {

    companion object {
        private val ALLOWED_LANGUAGES = setOf("ru", "en", "uk", "pl")
    }

    private fun Room.toDto() = RoomDto(
        code = code,
        language = language,
        isPaid = isPaid ?: false,
        aiEnabled = geminiService.isEnabled,
        aiFreeMode = geminiService.isFreeMode,
        aiGenerationsUsed = aiGenerationsCount,
        aiGenerationsLimit = geminiService.maxGenerationsPerRoom,
    )

    @PostMapping
    fun createRoom(@RequestParam(required = false, defaultValue = "ru") lang: String): RoomDto {
        if (lang !in ALLOWED_LANGUAGES) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported language: $lang")
        }
        return roomService.createNewRoom(lang).toDto()
    }

    @GetMapping("/{code}")
    fun getRoom(@PathVariable code: Int): ResponseEntity<RoomDto> {
        val room = roomService.getRoom(code)
        return if (room != null) {
            ResponseEntity.ok(room.toDto())
        } else {
            ResponseEntity.notFound().build()
        }
    }

    @PostMapping("/{code}/pay")
    fun checkPaymentStatus(@PathVariable code: Int): RoomDto {
        val room = roomService.getRoom(code) ?: throw RoomNotFoundException(code)
        return room.toDto()
    }

    @GetMapping("/{code}/notShownCount")
    fun getNotShownCount(@PathVariable code: Int): ResponseEntity<Long> {
        return if (roomService.roomExists(code)) {
            val count = questionService.countNotShown(code)
            ResponseEntity.ok(count)
        } else {
            ResponseEntity.notFound().build()
        }
    }    
    
    @PostMapping("/{code}/load")
    fun loadPredefinedQuestionsToRoom(@RequestBody importParametersDto: ImportParametersDto, @PathVariable code: Int): ResponseEntity<Long> {
        return if (roomService.roomExists(code)) {
            val count = questionService.importQuestionsByParameters(importParametersDto, code)
            ResponseEntity.ok(count)
        } else {
            ResponseEntity.notFound().build()
        }
    }
    
    @PostMapping("/{code}/upload")
    fun postQuestion(@RequestParam("file") file: MultipartFile, @PathVariable code: Int): ResponseEntity<Long> {
        return if (roomService.roomExists(code)) {
            val count = questionService.importQuestionsFromStream(file.inputStream, code)
            ResponseEntity.ok(count)
        } else {
            ResponseEntity.notFound().build()
        }
    }

    @PostMapping("/{code}/generate-ai")
    fun generateAiQuestions(@PathVariable code: Int): ResponseEntity<Any> {
        return try {
            ResponseEntity.ok(questionService.generateAiQuestions(code))
        } catch (e: ResponseStatusException) {
            ResponseEntity.status(e.statusCode).body(mapOf("error" to e.reason))
        } catch (e: IllegalArgumentException) {
            ResponseEntity.badRequest().body(mapOf("error" to e.message))
        } catch (e: Exception) {
            ResponseEntity.internalServerError().body(mapOf("error" to e.message))
        }
    }
    
}