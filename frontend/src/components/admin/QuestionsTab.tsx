import React, { useMemo, useState } from 'react';
import { AdminQuestion, SortDir, SortableTh, textCollator } from './types';

type QSortCol = 'dateAdded' | 'roomCode' | 'question' | 'isPredefined' | 'wasShown';
type TypeFilter = 'all' | 'custom' | 'ai' | 'predefined';
type StatusFilter = 'all' | 'waiting' | 'shown';

const PAGE_SIZE = 50;

interface QuestionsTabProps {
    questions: AdminQuestion[];
    roomCodeFilter: number | null;
    onClearRoomFilter: () => void;
    onSelectRoomFilter: (code: number) => void;
    onToggleShown: (id: number) => void;
    onDeleteQuestion: (id: number) => void;
}

export const QuestionsTab: React.FC<QuestionsTabProps> = ({
    questions,
    roomCodeFilter,
    onClearRoomFilter,
    onSelectRoomFilter,
    onToggleShown,
    onDeleteQuestion
}) => {
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [sortCol, setSortCol] = useState<QSortCol>('dateAdded');
    const [sortDir, setSortDir] = useState<SortDir>('desc');
    const [page, setPage] = useState(0);

    const handleSort = (col: QSortCol) => {
        setPage(0);
        if (col === sortCol) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortCol(col);
            setSortDir(col === 'dateAdded' ? 'desc' : 'asc');
        }
    };

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        const factor = sortDir === 'asc' ? 1 : -1;

        return questions
            .filter(item => {
                if (roomCodeFilter != null && item.roomCode !== roomCodeFilter) return false;
                if (typeFilter === 'custom' && (item.isPredefined || item.isAi)) return false;
                if (typeFilter === 'ai' && !item.isAi) return false;
                if (typeFilter === 'predefined' && !item.isPredefined) return false;
                if (statusFilter === 'waiting' && item.wasShown) return false;
                if (statusFilter === 'shown' && !item.wasShown) return false;
                if (q && !item.question.toLowerCase().includes(q) && !String(item.roomCode).includes(q)) return false;
                return true;
            })
            .sort((a, b) => {
                switch (sortCol) {
                    case 'roomCode':
                        return factor * (a.roomCode - b.roomCode);
                    case 'question':
                        return factor * textCollator.compare(a.question, b.question);
                    case 'isPredefined': {
                        const rank = (x: AdminQuestion) => (x.isPredefined ? 2 : x.isAi ? 1 : 0);
                        return factor * (rank(a) - rank(b));
                    }
                    case 'wasShown':
                        return factor * (Number(a.wasShown) - Number(b.wasShown));
                    case 'dateAdded':
                    default:
                        return factor * (new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime());
                }
            });
    }, [questions, roomCodeFilter, typeFilter, statusFilter, search, sortCol, sortDir]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages - 1);
    const pageRows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    return (
        <div>
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                        placeholder="Поиск по тексту или коду комнаты..."
                        className="bg-black/25 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-blue-500/50 w-full sm:w-72"
                    />
                    {roomCodeFilter != null && (
                        <button
                            type="button"
                            onClick={() => { onClearRoomFilter(); setPage(0); }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-200 text-xs font-bold cursor-pointer hover:bg-blue-500/30"
                        >
                            <span>Комната {roomCodeFilter}</span>
                            <span aria-hidden="true">✕</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                        {([
                            ['all', 'Все'],
                            ['custom', 'Свои'],
                            ['ai', 'AI'],
                            ['predefined', 'Встроенные']
                        ] as [TypeFilter, string][]).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => { setTypeFilter(key); setPage(0); }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border-0 ${
                                    typeFilter === key
                                        ? 'bg-purple-500/30 text-purple-200'
                                        : 'bg-transparent text-gray-400 hover:text-white'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                        {([
                            ['all', 'Все'],
                            ['waiting', 'Ожидают'],
                            ['shown', 'Показаны']
                        ] as [StatusFilter, string][]).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => { setStatusFilter(key); setPage(0); }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border-0 ${
                                    statusFilter === key
                                        ? 'bg-emerald-500/25 text-emerald-200'
                                        : 'bg-transparent text-gray-400 hover:text-white'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="text-xs text-gray-400 mb-3">
                Найдено вопросов: <span className="text-white font-semibold">{filtered.length}</span>
                {filtered.length !== questions.length && <span> из {questions.length}</span>}
            </div>

            <div className="overflow-x-auto" role="region" aria-label="Вопросы комнат" tabIndex={0}>
                {pageRows.length > 0 ? (
                    <table className="w-full min-w-[700px] text-left border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-white/10">
                                <SortableTh column="roomCode" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Комната</SortableTh>
                                <SortableTh column="question" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Текст</SortableTh>
                                <SortableTh column="dateAdded" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Добавлен</SortableTh>
                                <SortableTh column="isPredefined" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Тип</SortableTh>
                                <SortableTh column="wasShown" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Статус</SortableTh>
                                <th scope="col" className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-gray-400 text-right">Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pageRows.map((q) => (
                                <tr key={q.id} className="border-b border-white/5 hover:bg-white/[0.03] transition-colors">
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => { onSelectRoomFilter(q.roomCode); setPage(0); }}
                                            title="Отфильтровать по этой комнате"
                                            className="font-mono font-bold text-gray-300 hover:text-blue-300 bg-transparent border-0 p-0 cursor-pointer"
                                        >
                                            {q.roomCode}
                                        </button>
                                    </td>
                                    <td className="py-3 px-3 text-white font-medium max-w-md break-words leading-snug">
                                        {q.question}
                                    </td>
                                    <td className="py-3 px-3 text-gray-400 whitespace-nowrap text-xs">
                                        {new Date(q.dateAdded).toLocaleString('ru-RU', {
                                            day: '2-digit',
                                            month: '2-digit',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        {q.isPredefined ? (
                                            <span className="text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full font-semibold text-xs">Встроенный</span>
                                        ) : q.isAi ? (
                                            <span className="text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full font-semibold text-xs">AI ✨</span>
                                        ) : (
                                            <span className="text-purple-300 bg-purple-500/15 px-2 py-0.5 rounded-full font-semibold text-xs">Свой</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => onToggleShown(q.id)}
                                            className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                                q.wasShown
                                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                                                    : 'bg-gray-500/10 text-gray-400 border border-gray-500/30 hover:bg-gray-500/20'
                                            }`}
                                        >
                                            {q.wasShown ? 'Показан' : 'Ожидает'}
                                        </button>
                                    </td>
                                    <td className="py-3 px-3 text-right whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => onDeleteQuestion(q.id)}
                                            className="px-2 py-1 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer bg-transparent border-0"
                                        >
                                            Удалить
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <div className="text-center py-10 text-gray-500 text-sm">
                        Нет вопросов по выбранным фильтрам
                    </div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/10 text-xs text-gray-400">
                    <span>Показано {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} из {filtered.length}</span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setPage(p => Math.max(0, p - 1))}
                            disabled={safePage === 0}
                            className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed hover:bg-white/10"
                        >
                            ← Назад
                        </button>
                        <span className="font-mono text-gray-300">{safePage + 1} / {totalPages}</span>
                        <button
                            type="button"
                            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                            disabled={safePage >= totalPages - 1}
                            className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed hover:bg-white/10"
                        >
                            Вперёд →
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
