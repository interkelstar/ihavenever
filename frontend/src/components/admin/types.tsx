import React from 'react';

export interface HistoricalStat {
    id: number;
    creationDate: string;
    questionsTotal: number;
    questionsShown: number;
    questionsPredefined: number;
    questionsAi?: number;
}

export interface ActiveRoom {
    code: number;
    dateCreated: string;
    language?: string;
    isPaid: boolean;
    aiGenerationsCount?: number;
    questionsTotal: number;
    questionsShown: number;
    questionsPredefined: number;
    questionsAi?: number;
}

export interface StatsData {
    historical: HistoricalStat[];
    activeRooms: ActiveRoom[];
    totalActiveRooms: number;
    totalActiveQuestions: number;
    totalActiveShownQuestions: number;
    totalActivePredefinedQuestions: number;
}

export interface AdminQuestion {
    id: number;
    question: string;
    roomCode: number;
    isPredefined: boolean;
    isAi?: boolean;
    wasShown: boolean;
    dateAdded: string;
}

export interface ArchivedRoom {
    roomCode: number;
    language: string;
    questionCount: number;
    lastArchived: string;
}

export interface AiPreviewResponse {
    prompt?: string;
    language?: string;
    seedCount?: number;
    questions?: string[];
}

export interface AiGenResult {
    id: string;
    timestamp: string;
    durationMs: number;
    roomCode: number | null;
    language: string;
    seedCount: number;
    questions: string[];
    prompt: string;
    editedPrompt: string;
    collapsed: boolean;
}

export type SortDir = 'asc' | 'desc';

export const AI_LANGUAGES: { code: string; label: string }[] = [
    { code: 'ru', label: 'RU' },
    { code: 'en', label: 'EN' },
    { code: 'uk', label: 'UK' },
    { code: 'pl', label: 'PL' }
];

export const textCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

interface SortableThProps<K extends string> {
    column: K;
    activeColumn: K;
    direction: SortDir;
    onSort: (column: K) => void;
    align?: 'left' | 'center';
    className?: string;
    children: React.ReactNode;
}

export function SortableTh<K extends string>({
    column,
    activeColumn,
    direction,
    onSort,
    align = 'left',
    className = '',
    children
}: SortableThProps<K>) {
    const isActive = column === activeColumn;
    const ariaSort = isActive ? (direction === 'asc' ? 'ascending' : 'descending') : undefined;

    return (
        <th scope="col" aria-sort={ariaSort} className={`p-0 ${className}`}>
            <button
                type="button"
                aria-description="Sortable"
                onClick={() => onSort(column)}
                className={`w-full min-h-[32px] py-2.5 px-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer bg-transparent border-0 focus-visible:outline-2 focus-visible:outline-blue-400 rounded ${
                    align === 'center' ? 'justify-center' : 'justify-start'
                } ${isActive ? 'text-white' : 'text-gray-400 hover:text-gray-200'}`}
            >
                <span>{children}</span>
                <span aria-hidden="true" className={`text-[10px] leading-none ${isActive ? 'text-blue-400' : 'opacity-30'}`}>
                    {isActive ? (direction === 'asc' ? '▲' : '▼') : '⇅'}
                </span>
            </button>
        </th>
    );
}
