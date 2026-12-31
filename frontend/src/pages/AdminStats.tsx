import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import axios from 'axios';
import { ActiveRoom, AdminQuestion, HistoricalStat, StatsData } from '../components/admin/types';
import { ActiveRoomsTab, HistoricalTab } from '../components/admin/RoomsTab';
import { QuestionsTab } from '../components/admin/QuestionsTab';
import { AiLabTab } from '../components/admin/AiLabTab';

type AdminTab = 'active' | 'historical' | 'questions' | 'ai-lab';

const generateDemoData = (): StatsData => {
    const now = new Date();
    const historical: HistoricalStat[] = Array.from({ length: 30 }).map((_, i) => {
        const date = new Date(now.getTime() - (30 - i) * 1.5 * 86_400_000);
        const questionsTotal = Math.floor(Math.random() * 30) + 15;
        const questionsShown = Math.floor(Math.random() * (questionsTotal - 5)) + 5;
        const questionsPredefined = Math.floor(questionsTotal * (Math.random() * 0.4 + 0.5));
        return {
            id: i + 1,
            creationDate: date.toISOString(),
            questionsTotal,
            questionsShown,
            questionsPredefined
        };
    });

    const activeRooms: ActiveRoom[] = [
        { code: 789456, dateCreated: new Date(now.getTime() - 1000 * 60 * 30).toISOString(), language: 'ru', isPaid: true, aiGenerationsCount: 1, questionsTotal: 25, questionsShown: 12, questionsPredefined: 10, questionsAi: 10 },
        { code: 456123, dateCreated: new Date(now.getTime() - 1000 * 60 * 120).toISOString(), language: 'en', isPaid: false, aiGenerationsCount: 1, questionsTotal: 40, questionsShown: 35, questionsPredefined: 15, questionsAi: 20 },
        { code: 112233, dateCreated: new Date(now.getTime() - 1000 * 60 * 360).toISOString(), language: 'uk', isPaid: false, aiGenerationsCount: 0, questionsTotal: 15, questionsShown: 0, questionsPredefined: 15, questionsAi: 0 },
        { code: 998877, dateCreated: new Date(now.getTime() - 1000 * 60 * 1440 * 2).toISOString(), language: 'pl', isPaid: true, aiGenerationsCount: 2, questionsTotal: 50, questionsShown: 10, questionsPredefined: 5, questionsAi: 40 }
    ];

    return {
        historical,
        activeRooms,
        totalActiveRooms: activeRooms.length,
        totalActiveQuestions: activeRooms.reduce((sum, r) => sum + r.questionsTotal, 0),
        totalActiveShownQuestions: activeRooms.reduce((sum, r) => sum + r.questionsShown, 0),
        totalActivePredefinedQuestions: activeRooms.reduce((sum, r) => sum + r.questionsPredefined, 0)
    };
};

const toDayKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatDayLabel = (date: Date) =>
    date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });

const AdminStats: React.FC = () => {
    const [data, setData] = useState<StatsData | null>(null);
    const [questions, setQuestions] = useState<AdminQuestion[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [isDemo, setIsDemo] = useState(false);
    const [authRequired, setAuthRequired] = useState(false);
    const [username, setUsername] = useState('admin');
    const [password, setPassword] = useState('');
    const [authError, setAuthError] = useState<string | null>(null);

    const [activeTab, setActiveTab] = useState<AdminTab>('active');
    const [questionRoomFilter, setQuestionRoomFilter] = useState<number | null>(null);
    const [aiLabSeed, setAiLabSeed] = useState<{ roomCode: number | null; language: string | null }>({
        roomCode: null,
        language: null
    });

    const [timeUnit, setTimeUnit] = useState<'all' | 'month' | 'week'>('all');
    const [timeOffset, setTimeOffset] = useState<number>(0);
    const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number; label: string; value: number } | null>(null);

    const [authHeader, setAuthHeader] = useState<string | null>(() => localStorage.getItem('admin_auth_header'));

    const authConfig = (headerOverride?: string | null) => {
        const h = headerOverride !== undefined ? headerOverride : authHeader;
        return h ? { headers: { Authorization: h } } : {};
    };

    const fetchStats = async (headerToUse?: string | null, silent = false) => {
        if (silent) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setAuthError(null);
        const effectiveHeader = headerToUse !== undefined ? headerToUse : authHeader;
        try {
            const config = authConfig(effectiveHeader);
            const [statsRes, qsRes] = await Promise.all([
                axios.get('/admin/api/statistics', config),
                axios.get('/admin/api/questions', config).catch(() => ({ data: [] }))
            ]);
            setData(statsRes.data);
            setQuestions(Array.isArray(qsRes.data) ? qsRes.data : []);
            setLastUpdated(new Date());
            setAuthRequired(false);
            if (effectiveHeader) {
                localStorage.setItem('admin_auth_header', effectiveHeader);
                setAuthHeader(effectiveHeader);
            }
        } catch (error: any) {
            console.error('Error fetching statistics:', error);
            if (error.response && error.response.status === 401) {
                setAuthRequired(true);
                if (headerToUse) {
                    setAuthError('Неверное имя пользователя или пароль.');
                }
                localStorage.removeItem('admin_auth_header');
                setAuthHeader(null);
            } else {
                setAuthError('Не удалось загрузить данные с сервера. Попробуйте позже.');
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        document.title = 'Админ-панель | Я никогда не...';
        fetchStats();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        const header = `Basic ${btoa(`${username}:${password}`)}`;
        fetchStats(header);
    };

    const handleLogout = () => {
        localStorage.removeItem('admin_auth_header');
        setAuthHeader(null);
        setAuthRequired(true);
        setPassword('');
        setData(null);
        setQuestions([]);
    };

    const toggleDemoMode = () => {
        if (isDemo) {
            setIsDemo(false);
            fetchStats();
        } else {
            setIsDemo(true);
            setData(generateDemoData());
            setQuestions([]);
            setAuthRequired(false);
        }
    };

    const recomputeActiveAggregates = (activeRooms: ActiveRoom[]) => ({
        totalActiveRooms: activeRooms.length,
        totalActiveQuestions: activeRooms.reduce((sum, r) => sum + r.questionsTotal, 0),
        totalActiveShownQuestions: activeRooms.reduce((sum, r) => sum + r.questionsShown, 0),
        totalActivePredefinedQuestions: activeRooms.reduce((sum, r) => sum + r.questionsPredefined, 0)
    });

    const deleteRoom = async (code: number) => {
        if (!window.confirm(`Удалить комнату ${code} и все её вопросы?`)) return;
        try {
            await axios.delete(`/admin/api/rooms/${code}`, authConfig());
            setData(prev => {
                if (!prev) return prev;
                const activeRooms = prev.activeRooms.filter(r => r.code !== code);
                return { ...prev, activeRooms, ...recomputeActiveAggregates(activeRooms) };
            });
            setQuestions(prev => prev.filter(q => q.roomCode !== code));
            if (questionRoomFilter === code) setQuestionRoomFilter(null);
        } catch (e) {
            console.error(e);
            alert('Ошибка при удалении комнаты');
        }
    };

    const deleteQuestion = async (id: number) => {
        if (!window.confirm('Удалить вопрос?')) return;
        try {
            await axios.delete(`/admin/api/questions/${id}`, authConfig());
            const deleted = questions.find(q => q.id === id);
            setQuestions(prev => prev.filter(q => q.id !== id));
            if (deleted) {
                setData(prev => {
                    if (!prev) return prev;
                    const activeRooms = prev.activeRooms.map(r => {
                        if (r.code !== deleted.roomCode) return r;
                        return {
                            ...r,
                            questionsTotal: r.questionsTotal - 1,
                            questionsShown: deleted.wasShown ? r.questionsShown - 1 : r.questionsShown,
                            questionsPredefined: deleted.isPredefined ? r.questionsPredefined - 1 : r.questionsPredefined,
                            questionsAi: deleted.isAi ? Math.max(0, (r.questionsAi ?? 0) - 1) : r.questionsAi
                        };
                    });
                    return { ...prev, activeRooms, ...recomputeActiveAggregates(activeRooms) };
                });
            }
        } catch (e) {
            console.error(e);
            alert('Ошибка при удалении вопроса');
        }
    };

    const toggleRoomPaid = async (code: number) => {
        try {
            await axios.patch(`/admin/api/rooms/${code}/toggle-paid`, {}, authConfig());
            setData(prev => {
                if (!prev) return prev;
                const activeRooms = prev.activeRooms.map(r => (r.code === code ? { ...r, isPaid: !r.isPaid } : r));
                return { ...prev, activeRooms };
            });
        } catch (e) {
            console.error(e);
            alert('Ошибка при изменении статуса оплаты');
        }
    };

    const toggleQuestionShown = async (id: number) => {
        try {
            await axios.patch(`/admin/api/questions/${id}/toggle-shown`, {}, authConfig());
            const target = questions.find(q => q.id === id);
            setQuestions(prev => prev.map(q => (q.id === id ? { ...q, wasShown: !q.wasShown } : q)));
            if (target) {
                const delta = target.wasShown ? -1 : 1;
                setData(prev => {
                    if (!prev) return prev;
                    const activeRooms = prev.activeRooms.map(r =>
                        r.code === target.roomCode ? { ...r, questionsShown: r.questionsShown + delta } : r
                    );
                    return { ...prev, activeRooms, ...recomputeActiveAggregates(activeRooms) };
                });
            }
        } catch (e) {
            console.error(e);
            alert('Ошибка при изменении статуса вопроса');
        }
    };

    if (authRequired) {
        return (
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card max-w-md mx-auto"
            >
                <div className="text-center mb-6">
                    <div className="w-16 h-16 bg-blue-500/10 border border-blue-500/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                    </div>
                    <h1 className="text-2xl font-bold text-white mb-2">Админ-панель</h1>
                    <p className="text-sm text-gray-400">Вход для управления комнатами и статистикой</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Логин</label>
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            autoComplete="username"
                            className="modern-input w-full"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Пароль</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            className="modern-input w-full"
                            required
                        />
                    </div>

                    {authError && <div className="modern-alert alert-error text-sm">{authError}</div>}

                    <button type="submit" className="modern-btn btn-primary w-full mt-6">
                        Войти
                    </button>
                </form>

                <div className="mt-6 text-center">
                    <button
                        type="button"
                        onClick={toggleDemoMode}
                        className="text-xs text-blue-400 hover:text-blue-300 transition underline bg-transparent border-0 cursor-pointer"
                    >
                        Посмотреть демо-режим
                    </button>
                </div>
            </motion.div>
        );
    }

    if (loading && !data) {
        return (
            <div className="glass-card text-center py-20">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                <h2 className="text-xl text-white">Загрузка статистики...</h2>
            </div>
        );
    }

    const rawStats = data || generateDemoData();

    // Time period calculation (anchored to day 1 for months to prevent 31st-of-month overflow)
    let start: Date | null = null;
    let end: Date | null = null;
    if (timeUnit === 'month') {
        const now = new Date();
        start = new Date(now.getFullYear(), now.getMonth() + timeOffset, 1, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth() + timeOffset + 1, 0, 23, 59, 59);
    } else if (timeUnit === 'week') {
        const now = new Date();
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0);
        start = new Date(monday.getTime() + timeOffset * 7 * 86_400_000);
        end = new Date(start.getTime() + 7 * 86_400_000 - 1000);
    }

    const periodLabel =
        timeUnit === 'all'
            ? 'Все время'
            : timeUnit === 'month' && start
                ? start.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
                : timeUnit === 'week' && start && end
                    ? `${start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} — ${end.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}`
                    : '';

    const filteredHistorical = rawStats.historical
        .filter(h => {
            if (!start || !end) return true;
            const d = new Date(h.creationDate);
            return d >= start && d <= end;
        })
        .sort((a, b) => new Date(b.creationDate).getTime() - new Date(a.creationDate).getTime());

    const filteredActive = rawStats.activeRooms
        .filter(r => {
            if (!start || !end) return true;
            const d = new Date(r.dateCreated);
            return d >= start && d <= end;
        })
        .sort((a, b) => new Date(b.dateCreated).getTime() - new Date(a.dateCreated).getTime());

    const totalRooms = filteredActive.length + filteredHistorical.length;
    const totalActiveQuestions = filteredActive.reduce((sum, r) => sum + r.questionsTotal, 0);
    const totalQuestions = totalActiveQuestions + filteredHistorical.reduce((sum, h) => sum + h.questionsTotal, 0);
    const totalShown =
        filteredActive.reduce((sum, r) => sum + r.questionsShown, 0) +
        filteredHistorical.reduce((sum, h) => sum + h.questionsShown, 0);
    const totalPredefined =
        filteredActive.reduce((sum, r) => sum + r.questionsPredefined, 0) +
        filteredHistorical.reduce((sum, h) => sum + h.questionsPredefined, 0);
    const totalAiQuestions = filteredActive.reduce((sum, r) => sum + (r.questionsAi ?? 0), 0);
    const totalCustom = Math.max(0, totalQuestions - totalPredefined - totalAiQuestions);
    const totalAiGenerations = filteredActive.reduce((sum, r) => sum + (r.aiGenerationsCount ?? 0), 0);

    const showRate = totalQuestions > 0 ? (totalShown / totalQuestions) * 100 : 0;
    const predefinedRate = totalQuestions > 0 ? (totalPredefined / totalQuestions) * 100 : 0;
    const aiRate = totalQuestions > 0 ? (totalAiQuestions / totalQuestions) * 100 : 0;
    const customRate = totalQuestions > 0 ? (totalCustom / totalQuestions) * 100 : 0;

    // Timeline data
    let timelineData: { date: string; count: number }[] = [];
    if (timeUnit === 'week' && start) {
        timelineData = Array.from({ length: 7 }).map((_, i) => ({
            date: formatDayLabel(new Date(start!.getTime() + i * 86_400_000)),
            count: 0
        }));
    } else if (timeUnit === 'month' && start && end) {
        const daysInMonth = end.getDate();
        timelineData = Array.from({ length: daysInMonth }).map((_, i) => ({
            date: formatDayLabel(new Date(start!.getFullYear(), start!.getMonth(), i + 1)),
            count: 0
        }));
    }

    const allTimeCounts = new Map<string, number>();
    const addToTimeline = (dateStr: string) => {
        const d = new Date(dateStr);
        if (timeUnit === 'all') {
            const key = toDayKey(d);
            allTimeCounts.set(key, (allTimeCounts.get(key) || 0) + 1);
            return;
        }
        const label = formatDayLabel(d);
        const existing = timelineData.find(t => t.date === label);
        if (existing) existing.count++;
    };

    filteredHistorical.forEach(h => addToTimeline(h.creationDate));
    filteredActive.forEach(r => addToTimeline(r.dateCreated));

    if (timeUnit === 'all') {
        const sortedEntries = Array.from(allTimeCounts.entries()).sort(([a], [b]) => a.localeCompare(b));
        timelineData = sortedEntries.map(([key, count]) => {
            const [y, m, d] = key.split('-').map(Number);
            return { date: formatDayLabel(new Date(y, m - 1, d)), count };
        });
        if (sortedEntries.length > 0 && timelineData.length < 5) {
            const [y, m, d] = sortedEntries[0][0].split('-').map(Number);
            const firstDate = new Date(y, m - 1, d);
            for (let i = 1; timelineData.length < 5; i++) {
                const prev = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate() - i);
                timelineData.unshift({ date: formatDayLabel(prev), count: 0 });
            }
        }
    }

    const chartWidth = 500;
    const chartHeight = 220;
    const paddingLeft = 40;
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 40;
    const plotWidth = chartWidth - paddingLeft - paddingRight;
    const plotHeight = chartHeight - paddingTop - paddingBottom;
    const maxTimelineValue = Math.max(...timelineData.map(d => d.count), 5);

    let linePath = '';
    let areaPath = '';
    const points: { x: number; y: number; label: string; value: number }[] = [];

    if (timelineData.length > 1) {
        timelineData.forEach((d, i) => {
            const x = paddingLeft + (i / (timelineData.length - 1)) * plotWidth;
            const y = paddingTop + plotHeight - (d.count / maxTimelineValue) * plotHeight;
            points.push({ x, y, label: d.date, value: d.count });

            if (i === 0) {
                linePath += `M ${x} ${y}`;
                areaPath += `M ${x} ${paddingTop + plotHeight} L ${x} ${y}`;
            } else {
                const prev = points[i - 1];
                const cpX = prev.x + (x - prev.x) / 2;
                linePath += ` C ${cpX} ${prev.y}, ${cpX} ${y}, ${x} ${y}`;
                areaPath += ` C ${cpX} ${prev.y}, ${cpX} ${y}, ${x} ${y}`;
            }
            if (i === timelineData.length - 1) {
                areaPath += ` L ${x} ${paddingTop + plotHeight} Z`;
            }
        });
    }

    return (
        <div className="w-full text-gray-200">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold text-white text-left mb-1 flex items-center gap-2">
                        <span>📊</span> Панель управления
                    </h1>
                    <p className="text-gray-400 text-xs">
                        {isDemo ? (
                            <span className="text-amber-400 font-semibold">Демонстрационный режим</span>
                        ) : (
                            <>
                                Живые данные
                                {lastUpdated && (
                                    <span className="text-gray-500"> · обновлено в {lastUpdated.toLocaleTimeString('ru-RU')}</span>
                                )}
                            </>
                        )}
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {!isDemo && (
                        <button
                            type="button"
                            onClick={() => fetchStats(undefined, true)}
                            disabled={refreshing}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-blue-500/15 border border-blue-500/30 text-blue-300 hover:bg-blue-500/25 transition-all cursor-pointer disabled:opacity-50"
                        >
                            {refreshing ? 'Обновляю…' : '↻ Обновить'}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={toggleDemoMode}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider border transition-all cursor-pointer ${
                            isDemo
                                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                : 'bg-white/5 border-white/10 hover:bg-white/10 text-gray-300'
                        }`}
                    >
                        {isDemo ? 'К реальным данным' : 'Демо'}
                    </button>
                    {!isDemo && (
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-red-500/10 border border-red-500/30 text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
                        >
                            Выйти
                        </button>
                    )}
                </div>
            </div>

            {/* Time Filter Toolbar */}
            <div className="glass-card p-4 mb-6 flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                    {([
                        ['all', 'Все время'],
                        ['month', 'По месяцам'],
                        ['week', 'По неделям']
                    ] as const).map(([unit, label]) => (
                        <button
                            key={unit}
                            type="button"
                            onClick={() => { setTimeUnit(unit); setTimeOffset(0); }}
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                                timeUnit === unit
                                    ? 'bg-blue-500 text-white shadow-md'
                                    : 'bg-transparent text-gray-400 hover:text-white hover:bg-white/5'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {timeUnit !== 'all' && (
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            aria-label="Предыдущий период"
                            onClick={() => setTimeOffset(prev => prev - 1)}
                            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-all cursor-pointer"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <span className="text-sm font-bold text-white tracking-wide min-w-[160px] text-center capitalize">
                            {periodLabel}
                        </span>
                        <button
                            type="button"
                            aria-label="Следующий период"
                            onClick={() => setTimeOffset(prev => prev + 1)}
                            disabled={timeOffset === 0}
                            className={`w-9 h-9 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-white transition-all ${
                                timeOffset === 0 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-white/10 cursor-pointer'
                            }`}
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                            </svg>
                        </button>
                        {timeOffset !== 0 && (
                            <button
                                type="button"
                                onClick={() => setTimeOffset(0)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-blue-300 hover:bg-white/10 cursor-pointer"
                            >
                                Текущий
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
                <div className="glass-card p-5 mb-0 flex flex-col justify-between border-l-4 border-l-blue-500">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Всего комнат</span>
                    <div className="flex items-baseline justify-between mt-2">
                        <span className="text-4xl font-extrabold text-white">{totalRooms}</span>
                        <span className="text-xs text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full font-semibold">
                            {filteredActive.length} акт.
                        </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">AI-генераций в акт.: <strong className="text-amber-300">{totalAiGenerations}</strong></p>
                </div>

                <div className="glass-card p-5 mb-0 flex flex-col justify-between border-l-4 border-l-purple-500">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Всего вопросов</span>
                    <div className="flex items-baseline justify-between mt-2">
                        <span className="text-4xl font-extrabold text-white">{totalQuestions}</span>
                        <span className="text-xs text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full font-semibold">
                            {totalActiveQuestions} в акт.
                        </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">Своих: <strong className="text-purple-300">{totalCustom}</strong> ({customRate.toFixed(0)}%)</p>
                </div>

                <div className="glass-card p-5 mb-0 flex flex-col justify-between border-l-4 border-l-emerald-500">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Показано игрокам</span>
                    <div className="flex items-baseline justify-between mt-2">
                        <span className="text-4xl font-extrabold text-white">{totalShown}</span>
                        <span className="text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full font-semibold">
                            {showRate.toFixed(0)}% вовлеч.
                        </span>
                    </div>
                    <div className="w-full bg-white/5 rounded-full h-1.5 mt-3 overflow-hidden">
                        <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${showRate}%` }}></div>
                    </div>
                </div>

                <div className="glass-card p-5 mb-0 flex flex-col justify-between border-l-4 border-l-cyan-500">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Встроенные</span>
                    <div className="flex items-baseline justify-between mt-2">
                        <span className="text-4xl font-extrabold text-white">{totalPredefined}</span>
                        <span className="text-xs text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full font-semibold">
                            {predefinedRate.toFixed(0)}%
                        </span>
                    </div>
                    <div className="w-full bg-purple-500 rounded-full h-1.5 mt-3 overflow-hidden flex">
                        <div className="bg-cyan-400 h-1.5" style={{ width: `${predefinedRate}%` }}></div>
                    </div>
                </div>
            </div>

            {/* Visual Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                <div className="glass-card lg:col-span-2 p-6 mb-0 flex flex-col justify-between relative overflow-visible">
                    <div>
                        <h3 className="text-lg font-bold text-white mb-1">Динамика создания комнат</h3>
                        <p className="text-xs text-gray-400 mb-4">Новые игровые сессии по дням</p>
                    </div>

                    <div className="relative h-60 w-full mt-2">
                        {timelineData.length > 1 && maxTimelineValue > 0 ? (
                            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full">
                                <defs>
                                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
                                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                                    </linearGradient>
                                </defs>

                                {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
                                    const y = paddingTop + plotHeight * (1 - ratio);
                                    const value = Math.round(ratio * maxTimelineValue);
                                    return (
                                        <g key={index} className="opacity-40">
                                            <line
                                                x1={paddingLeft}
                                                y1={y}
                                                x2={chartWidth - paddingRight}
                                                y2={y}
                                                stroke="rgba(255,255,255,0.08)"
                                                strokeWidth="1"
                                                strokeDasharray="4,4"
                                            />
                                            <text x={paddingLeft - 8} y={y + 4} fill="rgba(255,255,255,0.4)" fontSize="10" textAnchor="end">
                                                {value}
                                            </text>
                                        </g>
                                    );
                                })}

                                {areaPath && <path d={areaPath} fill="url(#chartGradient)" />}
                                {linePath && <path d={linePath} fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" />}

                                {points.map((p, idx) => (
                                    <circle
                                        key={idx}
                                        cx={p.x}
                                        cy={p.y}
                                        r={hoveredPoint?.label === p.label ? '6' : '4'}
                                        fill={hoveredPoint?.label === p.label ? '#60a5fa' : '#3b82f6'}
                                        stroke="#1a1a2e"
                                        strokeWidth="2"
                                        className="transition-all cursor-pointer duration-150"
                                        onMouseEnter={() => setHoveredPoint(p)}
                                        onMouseLeave={() => setHoveredPoint(null)}
                                    />
                                ))}

                                {timelineData.map((d, i) => {
                                    const step = Math.max(Math.ceil(timelineData.length / 8), 1);
                                    if (i % step !== 0 && i !== timelineData.length - 1) return null;
                                    const x = paddingLeft + (i / (timelineData.length - 1)) * plotWidth;
                                    return (
                                        <text key={i} x={x} y={chartHeight - 15} fill="rgba(255,255,255,0.4)" fontSize="9" textAnchor="middle">
                                            {d.date}
                                        </text>
                                    );
                                })}
                            </svg>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
                                Недостаточно данных за выбранный период
                            </div>
                        )}

                        {hoveredPoint && (
                            <div
                                className="absolute bg-slate-900/95 border border-blue-500/30 rounded-xl px-3 py-1.5 shadow-xl text-xs pointer-events-none transform -translate-x-1/2 -translate-y-full"
                                style={{
                                    left: `${Math.min(90, Math.max(10, (hoveredPoint.x / chartWidth) * 100))}%`,
                                    top: `${Math.max(12, (hoveredPoint.y / chartHeight) * 100 - 4)}%`
                                }}
                            >
                                <span className="font-semibold block text-gray-400">{hoveredPoint.label}</span>
                                <span className="text-white text-sm font-bold">{hoveredPoint.value} комн.</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="glass-card p-6 mb-0 flex flex-col justify-between">
                    <div>
                        <h3 className="text-lg font-bold text-white mb-1">Состав вопросов</h3>
                        <p className="text-xs text-gray-400 mb-6">Встроенные, AI и пользовательские</p>
                    </div>

                    <div className="flex flex-col items-center justify-center gap-6">
                        <div className="relative w-36 h-36">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="rgba(255,255,255,0.05)" strokeWidth="10" />
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#a855f7" strokeWidth="10" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="40"
                                    fill="transparent"
                                    stroke="#f59e0b"
                                    strokeWidth="10"
                                    strokeDasharray={`${2 * Math.PI * 40}`}
                                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - (predefinedRate + aiRate) / 100)}`}
                                />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="40"
                                    fill="transparent"
                                    stroke="#22d3ee"
                                    strokeWidth="10"
                                    strokeDasharray={`${2 * Math.PI * 40}`}
                                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - predefinedRate / 100)}`}
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-2xl font-extrabold text-white">{predefinedRate.toFixed(0)}%</span>
                                <span className="text-[10px] text-gray-400 uppercase font-semibold">Встроенные</span>
                            </div>
                        </div>

                        <div className="w-full grid grid-cols-3 gap-2 text-center mt-2">
                            <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-2">
                                <span className="text-[11px] font-bold text-cyan-400 block">Встроенные</span>
                                <span className="text-base font-extrabold text-white">{totalPredefined}</span>
                            </div>
                            <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-2">
                                <span className="text-[11px] font-bold text-amber-300 block">AI ✨</span>
                                <span className="text-base font-extrabold text-white">{totalAiQuestions}</span>
                            </div>
                            <div className="bg-purple-500/5 border border-purple-500/20 rounded-xl p-2">
                                <span className="text-[11px] font-bold text-purple-400 block">Свои</span>
                                <span className="text-base font-extrabold text-white">{totalCustom}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabs & Data Tables */}
            <div className="glass-card p-6">
                <div className="flex items-center gap-6 overflow-x-auto border-b border-white/10 pb-3 mb-6">
                    {([
                        ['active', `Активные комнаты (${filteredActive.length})`, 'border-blue-500 text-white'],
                        ['historical', `История сессий (${filteredHistorical.length})`, 'border-blue-500 text-white'],
                        ['questions', `Все вопросы (${questions.length})`, 'border-blue-500 text-white'],
                        ['ai-lab', '🧪 AI Лаборатория', 'border-amber-500 text-amber-300']
                    ] as [AdminTab, string, string][]).map(([tab, label, activeClasses]) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setActiveTab(tab)}
                            className={`pb-2 text-sm font-semibold border-b-2 whitespace-nowrap transition-all cursor-pointer bg-transparent border-t-0 border-x-0 ${
                                activeTab === tab ? activeClasses : 'border-transparent text-gray-400 hover:text-white'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {activeTab === 'active' && (
                    <ActiveRoomsTab
                        rooms={filteredActive}
                        onDeleteRoom={deleteRoom}
                        onToggleRoomPaid={toggleRoomPaid}
                        onInspectQuestions={(code) => {
                            setQuestionRoomFilter(code);
                            setActiveTab('questions');
                        }}
                        onOpenInAiLab={(roomCode, language) => {
                            setAiLabSeed({ roomCode, language: language || null });
                            setActiveTab('ai-lab');
                        }}
                    />
                )}

                {activeTab === 'historical' && <HistoricalTab sessions={filteredHistorical} />}

                {activeTab === 'questions' && (
                    <QuestionsTab
                        questions={questions}
                        roomCodeFilter={questionRoomFilter}
                        onClearRoomFilter={() => setQuestionRoomFilter(null)}
                        onSelectRoomFilter={(code) => setQuestionRoomFilter(code)}
                        onToggleShown={toggleQuestionShown}
                        onDeleteQuestion={deleteQuestion}
                    />
                )}

                {activeTab === 'ai-lab' && (
                    <AiLabTab
                        authHeader={authHeader}
                        activeRooms={rawStats.activeRooms}
                        initialRoomCode={aiLabSeed.roomCode}
                        initialLanguage={aiLabSeed.language}
                    />
                )}
            </div>
        </div>
    );
};

export default AdminStats;
