import React, { useMemo, useState } from 'react';
import { ActiveRoom, HistoricalStat, SortDir, SortableTh } from './types';

type ActiveSortCol = 'dateCreated' | 'code' | 'questionsTotal' | 'customCount' | 'aiGenerationsCount' | 'shownPct';
type ActiveFilter = 'all' | 'with-custom' | 'with-ai';

interface ActiveRoomsTabProps {
    rooms: ActiveRoom[];
    onDeleteRoom: (code: number) => void;
    onToggleRoomPaid: (code: number) => void;
    onInspectQuestions: (roomCode: number) => void;
    onOpenInAiLab: (roomCode: number, language?: string) => void;
}

export const ActiveRoomsTab: React.FC<ActiveRoomsTabProps> = ({
    rooms,
    onDeleteRoom,
    onToggleRoomPaid,
    onInspectQuestions,
    onOpenInAiLab
}) => {
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<ActiveFilter>('all');
    const [sortCol, setSortCol] = useState<ActiveSortCol>('dateCreated');
    const [sortDir, setSortDir] = useState<SortDir>('desc');

    const handleSort = (col: ActiveSortCol) => {
        if (col === sortCol) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortCol(col);
            setSortDir(col === 'code' ? 'asc' : 'desc');
        }
    };

    const visibleRooms = useMemo(() => {
        const q = search.trim();
        return rooms
            .filter(r => {
                if (q && !String(r.code).includes(q) && !(r.language || '').toLowerCase().includes(q.toLowerCase())) {
                    return false;
                }
                if (filter === 'with-custom' && r.questionsTotal - r.questionsPredefined - (r.questionsAi ?? 0) <= 0) return false;
                if (filter === 'with-ai' && (r.aiGenerationsCount ?? 0) <= 0 && (r.questionsAi ?? 0) <= 0) return false;
                return true;
            })
            .sort((a, b) => {
                const factor = sortDir === 'asc' ? 1 : -1;
                switch (sortCol) {
                    case 'code':
                        return factor * (a.code - b.code);
                    case 'questionsTotal':
                        return factor * (a.questionsTotal - b.questionsTotal);
                    case 'customCount':
                        return factor * (
                            (a.questionsTotal - a.questionsPredefined - (a.questionsAi ?? 0)) -
                            (b.questionsTotal - b.questionsPredefined - (b.questionsAi ?? 0))
                        );
                    case 'aiGenerationsCount':
                        return factor * ((a.aiGenerationsCount ?? 0) - (b.aiGenerationsCount ?? 0));
                    case 'shownPct': {
                        const pctA = a.questionsTotal > 0 ? a.questionsShown / a.questionsTotal : 0;
                        const pctB = b.questionsTotal > 0 ? b.questionsShown / b.questionsTotal : 0;
                        return factor * (pctA - pctB);
                    }
                    case 'dateCreated':
                    default:
                        return factor * (new Date(a.dateCreated).getTime() - new Date(b.dateCreated).getTime());
                }
            });
    }, [rooms, search, filter, sortCol, sortDir]);

    return (
        <div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
                <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Поиск по коду комнаты или языку..."
                    className="bg-black/25 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-blue-500/50 sm:w-72"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                    {([
                        ['all', 'Все'],
                        ['with-custom', 'Со своими'],
                        ['with-ai', 'С AI']
                    ] as [ActiveFilter, string][]).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setFilter(key)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                                filter === key
                                    ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                                    : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="overflow-x-auto" role="region" aria-label="Активные комнаты" tabIndex={0}>
                {visibleRooms.length > 0 ? (
                    <table className="w-full min-w-[760px] text-left border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-white/10">
                                <SortableTh column="code" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Код</SortableTh>
                                <th scope="col" className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-gray-400 text-center">Язык</th>
                                <SortableTh column="dateCreated" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Создана</SortableTh>
                                <SortableTh column="questionsTotal" activeColumn={sortCol} direction={sortDir} onSort={handleSort} align="center">Всего</SortableTh>
                                <SortableTh column="customCount" activeColumn={sortCol} direction={sortDir} onSort={handleSort} align="center">Своих</SortableTh>
                                <SortableTh column="aiGenerationsCount" activeColumn={sortCol} direction={sortDir} onSort={handleSort} align="center">AI (вопр / ген)</SortableTh>
                                <th scope="col" className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-gray-400 text-center">Оплата</th>
                                <SortableTh column="shownPct" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Прогресс</SortableTh>
                                <th scope="col" className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-gray-400 text-right">Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleRooms.map((room) => {
                                const aiQuestions = room.questionsAi ?? 0;
                                const customCount = Math.max(0, room.questionsTotal - room.questionsPredefined - aiQuestions);
                                const pctShown = room.questionsTotal > 0 ? (room.questionsShown / room.questionsTotal) * 100 : 0;
                                const aiCount = room.aiGenerationsCount ?? 0;
                                return (
                                    <tr key={room.code} className="border-b border-white/5 hover:bg-white/[0.03] transition-colors">
                                        <td className="py-3 px-3">
                                            <button
                                                type="button"
                                                onClick={() => onInspectQuestions(room.code)}
                                                title="Открыть вопросы этой комнаты"
                                                className="font-mono font-bold text-blue-300 hover:text-blue-200 underline decoration-blue-500/40 underline-offset-4 bg-transparent border-0 p-0 cursor-pointer text-base"
                                            >
                                                {room.code}
                                            </button>
                                        </td>
                                        <td className="py-3 px-3 text-center">
                                            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-white/5 text-gray-300">
                                                {room.language || '—'}
                                            </span>
                                        </td>
                                        <td className="py-3 px-3 text-gray-300 whitespace-nowrap">
                                            {new Date(room.dateCreated).toLocaleString('ru-RU', {
                                                day: '2-digit',
                                                month: '2-digit',
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            })}
                                        </td>
                                        <td className="py-3 px-3 text-center font-semibold text-white">
                                            {room.questionsTotal}
                                        </td>
                                        <td className="py-3 px-3 text-center">
                                            <span className={customCount > 0 ? 'text-purple-400 font-semibold' : 'text-gray-500'}>
                                                {customCount}
                                            </span>
                                        </td>
                                        <td className="py-3 px-3 text-center whitespace-nowrap">
                                            <span className={`font-mono text-xs px-2 py-0.5 rounded-full ${
                                                aiCount > 0 || aiQuestions > 0
                                                    ? 'bg-amber-500/15 text-amber-300 font-bold'
                                                    : 'text-gray-500'
                                            }`}>
                                                {aiQuestions} / {aiCount}
                                            </span>
                                        </td>
                                        <td className="py-3 px-3 text-center">
                                            <button
                                                type="button"
                                                onClick={() => onToggleRoomPaid(room.code)}
                                                className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                                    room.isPaid
                                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30'
                                                        : 'bg-gray-500/10 text-gray-400 border border-gray-500/30 hover:bg-gray-500/20'
                                                }`}
                                            >
                                                {room.isPaid ? 'Paid' : 'Free'}
                                            </button>
                                        </td>
                                        <td className="py-3 px-3 w-44">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-20 bg-white/5 rounded-full h-1.5 overflow-hidden">
                                                    <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${pctShown}%` }}></div>
                                                </div>
                                                <span className="font-semibold text-xs text-gray-200 whitespace-nowrap">
                                                    {room.questionsShown}/{room.questionsTotal}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-3 px-3 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenInAiLab(room.code, room.language)}
                                                    title="Проверить генерацию в AI Lab с вопросами этой комнаты"
                                                    className="px-2 py-1 rounded-lg text-xs font-semibold bg-amber-500/10 border border-amber-500/25 text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                                                >
                                                    🧪 AI
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteRoom(room.code)}
                                                    className="px-2 py-1 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer bg-transparent border-0"
                                                >
                                                    Удалить
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                ) : (
                    <div className="text-center py-10 text-gray-500 text-sm">
                        Нет активных комнат по текущему фильтру
                    </div>
                )}
            </div>
        </div>
    );
};

type HistSortCol = 'creationDate' | 'id' | 'questionsTotal' | 'customCount' | 'shownPct';
const HIST_PAGE_SIZE = 25;

interface HistoricalTabProps {
    sessions: HistoricalStat[];
}

export const HistoricalTab: React.FC<HistoricalTabProps> = ({ sessions }) => {
    const [sortCol, setSortCol] = useState<HistSortCol>('creationDate');
    const [sortDir, setSortDir] = useState<SortDir>('desc');
    const [page, setPage] = useState(0);

    const handleSort = (col: HistSortCol) => {
        setPage(0);
        if (col === sortCol) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortCol(col);
            setSortDir('desc');
        }
    };

    const sorted = useMemo(() => {
        const factor = sortDir === 'asc' ? 1 : -1;
        return [...sessions].sort((a, b) => {
            switch (sortCol) {
                case 'id':
                    return factor * (a.id - b.id);
                case 'questionsTotal':
                    return factor * (a.questionsTotal - b.questionsTotal);
                case 'customCount':
                    return factor * ((a.questionsTotal - a.questionsPredefined) - (b.questionsTotal - b.questionsPredefined));
                case 'shownPct': {
                    const pctA = a.questionsTotal > 0 ? a.questionsShown / a.questionsTotal : 0;
                    const pctB = b.questionsTotal > 0 ? b.questionsShown / b.questionsTotal : 0;
                    return factor * (pctA - pctB);
                }
                case 'creationDate':
                default:
                    return factor * (new Date(a.creationDate).getTime() - new Date(b.creationDate).getTime());
            }
        });
    }, [sessions, sortCol, sortDir]);

    const totalPages = Math.max(1, Math.ceil(sorted.length / HIST_PAGE_SIZE));
    const safePage = Math.min(page, totalPages - 1);
    const pageRows = sorted.slice(safePage * HIST_PAGE_SIZE, (safePage + 1) * HIST_PAGE_SIZE);

    return (
        <div>
            <div className="overflow-x-auto" role="region" aria-label="История сессий" tabIndex={0}>
                {pageRows.length > 0 ? (
                    <table className="w-full min-w-[640px] text-left border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-white/10">
                                <SortableTh column="id" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>ID</SortableTh>
                                <SortableTh column="creationDate" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Была активна</SortableTh>
                                <SortableTh column="questionsTotal" activeColumn={sortCol} direction={sortDir} onSort={handleSort} align="center">Всего</SortableTh>
                                <th scope="col" className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-gray-400 text-center">Встроенных</th>
                                <SortableTh column="customCount" activeColumn={sortCol} direction={sortDir} onSort={handleSort} align="center">Своих</SortableTh>
                                <SortableTh column="shownPct" activeColumn={sortCol} direction={sortDir} onSort={handleSort}>Просмотрено</SortableTh>
                            </tr>
                        </thead>
                        <tbody>
                            {pageRows.map((hist) => {
                                const customCount = hist.questionsTotal - hist.questionsPredefined;
                                const pctShown = hist.questionsTotal > 0 ? (hist.questionsShown / hist.questionsTotal) * 100 : 0;
                                return (
                                    <tr key={hist.id} className="border-b border-white/5 hover:bg-white/[0.03] transition-colors">
                                        <td className="py-3 px-3 font-mono font-bold text-gray-400">#{hist.id}</td>
                                        <td className="py-3 px-3 text-gray-300 whitespace-nowrap">
                                            {new Date(hist.creationDate).toLocaleString('ru-RU', {
                                                day: '2-digit',
                                                month: '2-digit',
                                                year: '2-digit',
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            })}
                                        </td>
                                        <td className="py-3 px-3 text-center font-semibold text-white">{hist.questionsTotal}</td>
                                        <td className="py-3 px-3 text-center text-cyan-400 font-medium">{hist.questionsPredefined}</td>
                                        <td className="py-3 px-3 text-center text-purple-400 font-medium">{customCount}</td>
                                        <td className="py-3 px-3 w-48">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-20 bg-white/5 rounded-full h-1.5 overflow-hidden">
                                                    <div className="bg-indigo-500/80 h-1.5 rounded-full" style={{ width: `${pctShown}%` }}></div>
                                                </div>
                                                <span className="font-semibold text-xs text-gray-200 whitespace-nowrap">
                                                    {hist.questionsShown}/{hist.questionsTotal}
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                ) : (
                    <div className="text-center py-10 text-gray-500 text-sm">
                        В истории пока нет записей за выбранный период
                    </div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/10 text-xs text-gray-400">
                    <span>Показано {safePage * HIST_PAGE_SIZE + 1}–{Math.min((safePage + 1) * HIST_PAGE_SIZE, sorted.length)} из {sorted.length}</span>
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
