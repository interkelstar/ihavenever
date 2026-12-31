import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ActiveRoom, AI_LANGUAGES, AiGenResult, AiPreviewResponse, ArchivedRoom } from './types';

const MAX_AI_RESULTS = 5;

interface AiLabTabProps {
    authHeader: string | null;
    activeRooms: ActiveRoom[];
    initialRoomCode: number | null;
    initialLanguage: string | null;
}

export const AiLabTab: React.FC<AiLabTabProps> = ({
    authHeader,
    activeRooms,
    initialRoomCode,
    initialLanguage
}) => {
    const [seedSource, setSeedSource] = useState<'active' | 'archived'>('active');
    const [archivedRooms, setArchivedRooms] = useState<ArchivedRoom[]>([]);
    const [archivedLoading, setArchivedLoading] = useState(false);
    const [archivedError, setArchivedError] = useState<string | null>(null);
    const [archivedLoaded, setArchivedLoaded] = useState(false);

    const [selectedRoom, setSelectedRoom] = useState<number | null>(initialRoomCode);
    const [language, setLanguage] = useState<string>(initialLanguage || 'ru');
    const [generating, setGenerating] = useState(false);
    const [genError, setGenError] = useState<string | null>(null);
    const [results, setResults] = useState<AiGenResult[]>([]);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    useEffect(() => {
        if (initialRoomCode != null) {
            setSelectedRoom(initialRoomCode);
            setSeedSource('active');
        }
        if (initialLanguage && AI_LANGUAGES.some(l => l.code === initialLanguage)) {
            setLanguage(initialLanguage);
        }
    }, [initialRoomCode, initialLanguage]);

    const authConfig = () => (authHeader ? { headers: { Authorization: authHeader } } : {});

    const fetchArchivedRooms = async () => {
        setArchivedLoading(true);
        setArchivedError(null);
        try {
            const res = await axios.get('/admin/api/ai/archived-rooms', authConfig());
            setArchivedRooms(Array.isArray(res.data) ? res.data : []);
        } catch (e) {
            console.error(e);
            setArchivedError('Не удалось загрузить архивные комнаты');
        } finally {
            setArchivedLoading(false);
            setArchivedLoaded(true);
        }
    };

    useEffect(() => {
        if (seedSource === 'archived' && !archivedLoaded && !archivedLoading) {
            fetchArchivedRooms();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seedSource]);

    const pickRoom = (roomCode: number, roomLang?: string) => {
        setSelectedRoom(roomCode);
        if (roomLang && AI_LANGUAGES.some(l => l.code === roomLang)) {
            setLanguage(roomLang);
        }
    };

    const runPreview = async (body: { roomCode?: number; language?: string; prompt?: string }) => {
        setGenerating(true);
        setGenError(null);
        const started = performance.now();
        try {
            const res = await axios.post('/admin/api/ai/preview', body, authConfig());
            const durationMs = Math.round(performance.now() - started);
            const data: AiPreviewResponse = res.data || {};
            const prompt = typeof data.prompt === 'string' ? data.prompt : (body.prompt || '');
            const nextResult: AiGenResult = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                timestamp: new Date().toISOString(),
                durationMs,
                roomCode: typeof body.roomCode === 'number' ? body.roomCode : null,
                language: data.language || body.language || language,
                seedCount: typeof data.seedCount === 'number' ? data.seedCount : 0,
                questions: Array.isArray(data.questions) ? data.questions : [],
                prompt,
                editedPrompt: prompt,
                collapsed: false
            };
            setResults(prev => [nextResult, ...prev.map(r => ({ ...r, collapsed: true }))].slice(0, MAX_AI_RESULTS));
        } catch (e: any) {
            console.error(e);
            const status = e?.response?.status;
            if (status === 503) {
                setGenError('Vertex AI / ADC не настроен на сервере');
            } else if (status === 502) {
                setGenError('Ошибка при обращении к Vertex AI (Gemini)');
            } else if (status === 404) {
                setGenError('Комната не найдена');
            } else {
                setGenError('Не удалось получить превью генерации');
            }
        } finally {
            setGenerating(false);
        }
    };

    const handleGenerate = () => {
        if (selectedRoom != null) {
            runPreview({ roomCode: selectedRoom, language });
        } else {
            runPreview({ language });
        }
    };

    const handleRegenerate = (result: AiGenResult) => {
        const body: { roomCode?: number; language?: string; prompt?: string } = {
            language: result.language,
            prompt: result.editedPrompt
        };
        if (result.roomCode != null) body.roomCode = result.roomCode;
        runPreview(body);
    };

    const copyQuestions = async (result: AiGenResult) => {
        try {
            const text = result.questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
            await navigator.clipboard.writeText(text);
            setCopiedId(result.id);
            setTimeout(() => setCopiedId(prev => (prev === result.id ? null : prev)), 1500);
        } catch (e) {
            console.error(e);
        }
    };

    const sortedActiveRooms = [...activeRooms].sort(
        (a, b) =>
            (b.questionsTotal - b.questionsPredefined - (b.questionsAi ?? 0)) -
            (a.questionsTotal - a.questionsPredefined - (a.questionsAi ?? 0))
    );

    return (
        <div>
            <div className="mb-6 p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <h3 className="text-base font-bold text-amber-300 flex items-center gap-2 mb-1">
                    <span>🧪</span> Тестирование генерации Gemini (Vertex AI)
                </h3>
                <p className="text-xs text-gray-400">
                    Выбери любую активную или архивную комнату как сид — либо запускай генерацию без сида, правь промпт и сравнивай результаты. Вопросы в комнату не сохраняются.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                <div className="lg:col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                            <button
                                type="button"
                                onClick={() => setSeedSource('active')}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                                    seedSource === 'active' ? 'bg-amber-500/25 text-amber-200' : 'bg-transparent text-gray-400 hover:text-white'
                                }`}
                            >
                                Активные ({activeRooms.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeedSource('archived')}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                                    seedSource === 'archived' ? 'bg-amber-500/25 text-amber-200' : 'bg-transparent text-gray-400 hover:text-white'
                                }`}
                            >
                                Архивные {archivedLoaded ? `(${archivedRooms.length})` : ''}
                            </button>
                        </div>

                        {seedSource === 'archived' && (
                            <button
                                type="button"
                                onClick={fetchArchivedRooms}
                                disabled={archivedLoading}
                                className="text-xs text-amber-400 hover:text-amber-300 transition-colors disabled:opacity-40 cursor-pointer bg-transparent border-0"
                            >
                                {archivedLoading ? 'Обновление…' : 'Обновить архив'}
                            </button>
                        )}
                    </div>

                    {seedSource === 'archived' && archivedError && (
                        <div className="modern-alert alert-error text-sm mb-3">{archivedError}</div>
                    )}

                    <div className="border border-white/10 rounded-xl overflow-hidden">
                        <div className="max-h-72 overflow-y-auto overflow-x-auto">
                            {seedSource === 'active' ? (
                                sortedActiveRooms.length > 0 ? (
                                    <table className="w-full text-left border-collapse text-sm">
                                        <thead>
                                            <tr className="border-b border-white/5 text-gray-400 text-xs font-bold uppercase tracking-wider sticky top-0 bg-[#161622]">
                                                <th scope="col" className="py-2 pl-3 pr-2">Код</th>
                                                <th scope="col" className="py-2 px-2">Язык</th>
                                                <th scope="col" className="py-2 px-2 text-center">Своих</th>
                                                <th scope="col" className="py-2 pr-3">Создана</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sortedActiveRooms.map((room) => {
                                                const customCount = Math.max(0, room.questionsTotal - room.questionsPredefined - (room.questionsAi ?? 0));
                                                const selected = selectedRoom === room.code;
                                                return (
                                                    <tr
                                                        key={room.code}
                                                        onClick={() => pickRoom(room.code, room.language)}
                                                        className={`border-b border-white/5 cursor-pointer transition-colors ${
                                                            selected ? 'bg-amber-500/15' : 'hover:bg-white/5'
                                                        }`}
                                                    >
                                                        <td className={`py-2.5 pl-3 pr-2 font-mono font-bold ${selected ? 'text-amber-300' : 'text-white'}`}>
                                                            {room.code}
                                                        </td>
                                                        <td className="py-2.5 px-2 text-gray-300 uppercase text-xs">{room.language || '—'}</td>
                                                        <td className={`py-2.5 px-2 text-center font-semibold ${customCount > 0 ? 'text-purple-300' : 'text-gray-500'}`}>
                                                            {customCount}
                                                        </td>
                                                        <td className="py-2.5 pr-3 text-gray-400 text-xs">
                                                            {new Date(room.dateCreated).toLocaleString('ru-RU', {
                                                                day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                                                            })}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="text-center py-10 text-gray-500 text-sm">Нет активных комнат</div>
                                )
                            ) : archivedLoading && archivedRooms.length === 0 ? (
                                <div className="text-center py-10 text-gray-500 text-sm">Загрузка комнат…</div>
                            ) : archivedRooms.length > 0 ? (
                                <table className="w-full text-left border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-white/5 text-gray-400 text-xs font-bold uppercase tracking-wider sticky top-0 bg-[#161622]">
                                            <th scope="col" className="py-2 pl-3 pr-2">Код</th>
                                            <th scope="col" className="py-2 px-2">Язык</th>
                                            <th scope="col" className="py-2 px-2 text-center">Своих</th>
                                            <th scope="col" className="py-2 pr-3">Архивирована</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {archivedRooms.map((room) => {
                                            const selected = selectedRoom === room.roomCode;
                                            return (
                                                <tr
                                                    key={room.roomCode}
                                                    onClick={() => pickRoom(room.roomCode, room.language)}
                                                    className={`border-b border-white/5 cursor-pointer transition-colors ${
                                                        selected ? 'bg-amber-500/15' : 'hover:bg-white/5'
                                                    }`}
                                                >
                                                    <td className={`py-2.5 pl-3 pr-2 font-mono font-bold ${selected ? 'text-amber-300' : 'text-white'}`}>
                                                        {room.roomCode}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-gray-300 uppercase text-xs">{room.language || '—'}</td>
                                                    <td className="py-2.5 px-2 text-center text-gray-300">{room.questionCount ?? '—'}</td>
                                                    <td className="py-2.5 pr-3 text-gray-400 text-xs">
                                                        {room.lastArchived ? new Date(room.lastArchived).toLocaleString('ru-RU', {
                                                            day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit'
                                                        }) : '—'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="text-center py-10 text-gray-500 text-sm">Архивных комнат не найдено</div>
                            )}
                        </div>
                    </div>

                    {selectedRoom != null && (
                        <div className="mt-2 flex items-center gap-2 text-xs">
                            <span className="text-gray-400">Выбрана комната как сид:</span>
                            <span className="font-mono font-bold text-amber-300">{selectedRoom}</span>
                            <button
                                type="button"
                                onClick={() => setSelectedRoom(null)}
                                className="text-red-400 hover:text-red-300 uppercase font-bold cursor-pointer bg-transparent border-0"
                            >
                                Сбросить
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex flex-col">
                    <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-2">Язык генерации</h4>
                    <p className="text-xs text-gray-400 mb-3">
                        Применяется и для пустой генерации, и при выбранной сид-комнате.
                    </p>
                    <div className="flex flex-wrap gap-2 mb-4">
                        {AI_LANGUAGES.map(l => (
                            <button
                                key={l.code}
                                type="button"
                                onClick={() => setLanguage(l.code)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                                    language === l.code
                                        ? 'bg-amber-500 border-amber-500 text-black'
                                        : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'
                                }`}
                            >
                                {l.label}
                            </button>
                        ))}
                    </div>

                    <div className="mt-auto">
                        {genError && <div className="modern-alert alert-error text-sm mb-3">{genError}</div>}
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={generating}
                            className="modern-btn btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            style={{ background: generating ? undefined : '#f59e0b', boxShadow: 'none' }}
                        >
                            {generating && (
                                <span className="inline-block w-4 h-4 border-2 border-black/40 border-t-black rounded-full animate-spin"></span>
                            )}
                            {generating ? 'Генерация…' : selectedRoom ? `Сгенерировать по #${selectedRoom}` : 'Сгенерировать без сида'}
                        </button>
                    </div>
                </div>
            </div>

            <div>
                <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
                    Результаты генерации {results.length > 0 && <span className="text-gray-500 normal-case font-medium">(последние {results.length})</span>}
                </h4>

                {results.length === 0 ? (
                    <div className="text-center py-10 text-gray-500 text-sm border border-dashed border-white/10 rounded-xl">
                        Пока нет сгенерированных результатов
                    </div>
                ) : (
                    <div className="space-y-4">
                        {results.map((result) => (
                            <div key={result.id} className="border border-white/10 rounded-xl overflow-hidden bg-white/[0.02]">
                                <button
                                    type="button"
                                    className="w-full flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-white/5 transition-colors bg-transparent border-0 text-left"
                                    onClick={() => setResults(prev => prev.map(r => r.id === result.id ? { ...r, collapsed: !r.collapsed } : r))}
                                >
                                    <div className="flex items-center gap-3 flex-wrap text-xs">
                                        <span className="text-white font-bold text-sm">
                                            {new Date(result.timestamp).toLocaleTimeString('ru-RU')}
                                        </span>
                                        <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full font-semibold uppercase">
                                            {result.language}
                                        </span>
                                        <span className="text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full font-mono">
                                            {(result.durationMs / 1000).toFixed(1)}s
                                        </span>
                                        {result.roomCode != null && (
                                            <span className="text-gray-300 font-mono">комната {result.roomCode}</span>
                                        )}
                                        <span className="text-gray-400">сид: {result.seedCount}</span>
                                        <span className="text-gray-400">вопросов: {result.questions.length}</span>
                                    </div>
                                    <svg
                                        className={`w-4 h-4 text-gray-400 transition-transform flex-shrink-0 ${result.collapsed ? '' : 'rotate-180'}`}
                                        fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                    >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                                    </svg>
                                </button>

                                {!result.collapsed && (
                                    <div className="px-4 pb-4 border-t border-white/5 pt-4">
                                        <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                                            Промпт (редактируемый)
                                        </label>
                                        <textarea
                                            value={result.editedPrompt}
                                            onChange={(e) => setResults(prev => prev.map(r => r.id === result.id ? { ...r, editedPrompt: e.target.value } : r))}
                                            className="w-full h-40 resize-y font-mono text-xs bg-black/30 border border-white/10 rounded-xl p-3 text-gray-200 outline-none focus:border-amber-500/50 overflow-y-auto"
                                            spellCheck={false}
                                        />
                                        <div className="flex justify-end mt-2">
                                            <button
                                                type="button"
                                                onClick={() => handleRegenerate(result)}
                                                disabled={generating}
                                                className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 transition-all disabled:opacity-40 cursor-pointer"
                                            >
                                                Перегенерировать с этим промптом
                                            </button>
                                        </div>

                                        <div className="mt-4 flex items-center justify-between">
                                            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                                                Сгенерированные вопросы ({result.questions.length})
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => copyQuestions(result)}
                                                className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors cursor-pointer bg-transparent border-0"
                                            >
                                                {copiedId === result.id ? '✓ Скопировано' : '📋 Копировать'}
                                            </button>
                                        </div>
                                        {result.questions.length > 0 ? (
                                            <ol className="list-decimal list-inside mt-2 space-y-1.5 text-sm text-gray-200">
                                                {result.questions.map((q, i) => (
                                                    <li key={i} className="pl-1">{q}</li>
                                                ))}
                                            </ol>
                                        ) : (
                                            <div className="text-xs text-gray-500 mt-2">Нет вопросов в ответе</div>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
