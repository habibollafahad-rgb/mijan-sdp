import { useState } from 'react';
import { Check, CheckSquare, Pencil, Square, X } from 'lucide-react';
import type { DailyGoal, StudyMood } from '../types/assistant';

interface TodayGoalsCardProps {
  goals: DailyGoal[];
  mood: StudyMood | null;
  onToggleGoal: (id: string) => void;
  onUpdateGoal: (id: string, text: string) => void;
  onSelectMood: (mood: StudyMood) => void;
}

const MOOD_OPTIONS: Array<{ id: StudyMood; label: string; bn: string }> = [
  { id: 'focused', label: 'Focused', bn: 'মনোযোগী' },
  { id: 'curious', label: 'Curious', bn: 'জানতে আগ্রহী' },
  { id: 'tired', label: 'Tired', bn: 'ক্লান্ত' },
  { id: 'stressed', label: 'Need Boost', bn: 'সহায়তা চাই' },
];

export function TodayGoalsCard({
  goals,
  mood,
  onToggleGoal,
  onUpdateGoal,
  onSelectMood,
}: TodayGoalsCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const completedCount = goals.filter((g) => g.completed).length;

  const startEdit = (goal: DailyGoal) => {
    setEditingId(goal.id);
    setDraftText(goal.text);
  };

  const commitEdit = (id: string) => {
    const trimmed = draftText.trim();
    if (trimmed) {
      onUpdateGoal(id, trimmed);
    }
    setEditingId(null);
    setDraftText('');
  };

  return (
    <div className="border-b border-slate-800/80 bg-[#0D1420] px-4 py-4 space-y-4">
      {/* Study Mood Check-in */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-300">
            আজকের পড়ার মুড কেমন?
          </span>
          {mood && (
            <span className="text-[11px] text-cyan-300">
              {MOOD_OPTIONS.find((m) => m.id === mood)?.bn}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {MOOD_OPTIONS.map((option) => {
            const active = mood === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectMood(option.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors border truncate ${
                  active
                    ? 'bg-[#12263A] border-cyan-500/40 text-cyan-200'
                    : 'bg-[#070B12] border-slate-800/90 text-slate-400 hover:text-slate-200'
                }`}
              >
                {option.bn} · {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Today's 3 Study Goals */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-100 tracking-wide">
            Today&apos;s 3 Study Goals
          </h2>
          <span className="text-xs font-mono-tabular text-cyan-300">
            {completedCount}/{goals.length}
          </span>
        </div>

        <div className="space-y-2">
          {goals.slice(0, 3).map((goal, index) => {
            const isEditing = editingId === goal.id;
            return (
              <div
                key={goal.id}
                className="flex items-start gap-2.5 px-2.5 py-2 rounded-lg bg-[#070B12] border border-slate-800/80 group"
              >
                <button
                  type="button"
                  onClick={() => onToggleGoal(goal.id)}
                  aria-label={goal.completed ? 'Mark study goal incomplete' : 'Mark study goal complete'}
                  className="mt-0.5 text-slate-400 hover:text-cyan-300 shrink-0"
                >
                  {goal.completed ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(goal.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        className="flex-1 min-w-0 px-2 py-0.5 rounded bg-[#0D1420] border border-cyan-500/50 text-xs text-slate-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(goal.id)}
                        aria-label="Save goal"
                        className="p-1 text-emerald-400 hover:bg-slate-800 rounded"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel"
                        className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <p
                      className={`text-xs leading-relaxed break-words ${
                        goal.completed ? 'line-through text-slate-500' : 'text-slate-200'
                      }`}
                    >
                      <span className="font-mono-tabular text-slate-500 mr-1.5">
                        {index + 1}.
                      </span>
                      {goal.text}
                    </p>
                  )}
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => startEdit(goal)}
                    aria-label="Edit study goal"
                    className="p-1 rounded text-slate-500 hover:text-slate-200 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
