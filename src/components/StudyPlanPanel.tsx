import { useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Clock,
  Coffee,
  Loader2,
  PlusCircle,
  Square,
  Trash2,
} from 'lucide-react';
import type { StudentProfile, StudyPlan } from '../types/assistant';

interface StudyPlanPanelProps {
  plans: StudyPlan[];
  activePlanId: string | null;
  profile: StudentProfile;
  speechLang: string;
  geminiApiKey: string;
  onPlanGenerated: (plan: StudyPlan) => void;
  onSelectPlan: (id: string) => void;
  onToggleTask: (planId: string, taskId: string) => void;
  onDeletePlan: (planId: string) => void;
  onSendToDailyGoal: (text: string) => void;
}

export function StudyPlanPanel({
  plans,
  activePlanId,
  profile,
  speechLang,
  geminiApiKey,
  onPlanGenerated,
  onSelectPlan,
  onToggleTask,
  onDeletePlan,
  onSendToDailyGoal,
}: StudyPlanPanelProps) {
  const [subjects, setSubjects] = useState(
    profile.favoriteSubjects || 'Physics, Mathematics, English'
  );
  const [examDate, setExamDate] = useState('');
  const [dailyHours, setDailyHours] = useState('3');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekly'>('daily');
  const [focusNote, setFocusNote] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const activePlan = plans.find((p) => p.id === activePlanId) || plans[0] || null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjects.trim() || isGenerating) return;
    setIsGenerating(true);
    setError('');

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (geminiApiKey.trim()) {
        headers['x-gemini-key'] = geminiApiKey.trim();
      }

      const res = await fetch('/api/study-plan', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subjects: subjects.trim(),
          examDate,
          dailyHours: Number(dailyHours) || 3,
          scheduleType,
          focusNote: focusNote.trim(),
          speechLang,
          profile,
        }),
      });

      const data = (await res.json()) as { plan?: StudyPlan; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'Could not generate study plan.');
      }

      onPlanGenerated(data.plan);
      setFocusNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study plan.');
    } finally {
      setIsGenerating(false);
    }
  };

  const studyTasksOnly = activePlan
    ? activePlan.tasks.filter((t) => !t.isBreak)
    : [];
  const completedCount = studyTasksOnly.filter((t) => t.completed).length;

  return (
    <div className="h-full overflow-y-auto obsidian-scroll bg-[#070B12] px-6 py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
        {/* Left: Generator Form */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1420] p-5 space-y-5">
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-100">
              Smart Study Plan Generator
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              আপনার বিষয়, পরীক্ষার তারিখ ও দৈনিক সময় দিন—মিজান আপনার জন্য বিরতিসহ বাস্তবসম্মত রুটিন তৈরি করে দেবে।
            </p>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="plan-subjects" className="text-xs font-medium text-slate-200">
                Subjects / Topics
              </label>
              <input
                id="plan-subjects"
                type="text"
                value={subjects}
                onChange={(e) => setSubjects(e.target.value)}
                placeholder="e.g. পদার্থবিজ্ঞান, গণিত, English Grammar"
                required
                className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="plan-exam-date" className="text-xs font-medium text-slate-200">
                  Exam / Target Date
                </label>
                <input
                  id="plan-exam-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plan-hours" className="text-xs font-medium text-slate-200">
                  Daily Hours
                </label>
                <input
                  id="plan-hours"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-cyan-500/60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-200 block">Schedule Mode</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#070B12] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setScheduleType('daily')}
                  className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                    scheduleType === 'daily'
                      ? 'bg-[#12263A] text-cyan-300 border border-cyan-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Daily Schedule
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleType('weekly')}
                  className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                    scheduleType === 'weekly'
                      ? 'bg-[#12263A] text-cyan-300 border border-cyan-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Weekly Plan
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="plan-note" className="text-xs font-medium text-slate-200">
                Focus Note (Optional)
              </label>
              <textarea
                id="plan-note"
                rows={2}
                value={focusNote}
                onChange={(e) => setFocusNote(e.target.value)}
                placeholder="যেমন: গণিতে বেশি সময় দরকার, সন্ধ্যায় পড়া শুরু করি..."
                className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 resize-none focus:outline-none focus:border-cyan-500/60"
              />
            </div>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isGenerating || !subjects.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 text-slate-950 text-xs font-semibold hover:bg-cyan-300 disabled:opacity-50 transition-colors"
            >
              {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isGenerating ? 'Building your schedule...' : 'Generate Study Plan'}</span>
            </button>
          </form>

          {plans.length > 0 && (
            <div className="pt-4 border-t border-slate-800/80 space-y-2">
              <p className="text-xs font-medium text-slate-400">Saved Study Plans</p>
              <div className="space-y-1.5">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                      activePlan?.id === p.id
                        ? 'bg-[#12263A] border-cyan-500/35 text-cyan-200'
                        : 'bg-[#070B12] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPlan(p.id)}
                      className="flex-1 text-left truncate font-medium"
                    >
                      {p.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlan(p.id)}
                      aria-label="Delete study plan"
                      className="text-slate-500 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Study Schedule */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1420] overflow-hidden">
          {!activePlan ? (
            <div className="px-8 py-16 text-center space-y-3">
              <p className="text-base font-medium text-slate-200">
                আপনার প্রথম স্টাডি প্ল্যান তৈরি করুন
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Enter your subjects and daily available hours on the left. মিজান will craft a balanced schedule with checkable tasks and restorative break reminders.
              </p>
            </div>
          ) : (
            <div>
              <div className="px-6 py-5 border-b border-slate-800/80 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-slate-100">{activePlan.title}</h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="font-mono-tabular">{activePlan.dailyHours} hrs/day</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activePlan.subjects}</span>
                    {activePlan.examDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                          <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Target {activePlan.examDate}</span>
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-cyan-200/90 pt-1">{activePlan.tip}</p>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-lg font-semibold font-mono-tabular text-cyan-300">
                    {completedCount}/{studyTasksOnly.length}
                  </div>
                  <div className="text-[11px] text-slate-400">Tasks completed</div>
                </div>
              </div>

              <div className="divide-y divide-slate-800/70">
                {activePlan.tasks.map((task) => {
                  if (task.isBreak) {
                    return (
                      <div
                        key={task.id}
                        className="px-6 py-3 bg-[#09101B] flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-center gap-3 text-amber-300/90">
                          <Coffee className="w-4 h-4 shrink-0" />
                          <div>
                            <span className="font-medium">Break Reminder</span>
                            <span className="text-slate-500 mx-2">·</span>
                            <span className="text-slate-300">
                              {task.breakReminder || task.topic}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-slate-500 shrink-0">
                          {task.dayLabel} · {task.timeSlot}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={task.id}
                      className="px-6 py-3.5 hover:bg-slate-800/20 transition-colors flex items-start gap-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(activePlan.id, task.id)}
                        aria-label={task.completed ? 'Mark study task incomplete' : 'Mark study task complete'}
                        className="mt-0.5 text-slate-400 hover:text-cyan-300 shrink-0"
                      >
                        {task.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-0.5">
                          <span className="font-medium text-cyan-300">{task.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{task.dayLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{task.timeSlot}</span>
                        </div>
                        <p
                          className={`text-sm leading-relaxed ${
                            task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {task.topic}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSendToDailyGoal(`${task.subject}: ${task.topic}`)}
                        title="Pin to Today's 3 Study Goals"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-800 text-[11px] text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors shrink-0 whitespace-nowrap"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Pin Goal</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
