import { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  Check,
  X,
} from 'lucide-react';
import type { MemoryCategory, MemoryItem } from '../types/assistant';

interface MemoryRailProps {
  memories: MemoryItem[];
  onAddMemory: (category: MemoryCategory, content: string) => void;
  onToggleGoal: (id: string) => void;
  onUpdateMemory: (id: string, content: string) => void;
  onDeleteMemory: (id: string) => void;
  onImportMemories: (items: MemoryItem[]) => void;
}

type FilterTab = 'all' | MemoryCategory;

const CATEGORY_LABELS: Record<MemoryCategory, { en: string; bn: string }> = {
  fact: { en: 'Fact', bn: 'তথ্য' },
  goal: { en: 'Goal', bn: 'লক্ষ্য' },
  note: { en: 'Note', bn: 'নোট' },
};

export function MemoryRail({
  memories,
  onAddMemory,
  onToggleGoal,
  onUpdateMemory,
  onDeleteMemory,
  onImportMemories,
}: MemoryRailProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('goal');
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => {
    const fact = memories.filter((m) => m.category === 'fact').length;
    const goal = memories.filter((m) => m.category === 'goal').length;
    const note = memories.filter((m) => m.category === 'note').length;
    return { all: memories.length, fact, goal, note };
  }, [memories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (q && !item.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filter, memories, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContent.trim();
    if (!trimmed) return;
    onAddMemory(newCategory, trimmed);
    setNewContent('');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      assistant: 'মিজান',
      memories,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mizan-memory-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { memories?: unknown } | unknown[];
      const rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { memories?: unknown }).memories)
          ? (parsed as { memories: unknown[] }).memories
          : null;

      if (!rawList) {
        throw new Error('Invalid JSON structure.');
      }

      const valid: MemoryItem[] = rawList
        .filter((item): item is MemoryItem => {
          return (
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as MemoryItem).content === 'string' &&
            ['fact', 'goal', 'note'].includes((item as MemoryItem).category)
          );
        })
        .map((item) => ({
          id: item.id || `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          category: item.category,
          content: item.content.trim(),
          completed: item.category === 'goal' ? Boolean(item.completed) : undefined,
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          source: item.source || 'user',
        }));

      onImportMemories(valid);
    } catch {
      setImportError('Could not import file. Expected a valid memory JSON export.');
    } finally {
      e.target.value = '';
    }
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditingText(item.content);
  };

  const commitEdit = (id: string) => {
    const trimmed = editingText.trim();
    if (trimmed) {
      onUpdateMemory(id, trimmed);
    }
    setEditingId(null);
    setEditingText('');
  };

  return (
    <aside className="flex flex-col h-full bg-[#0D1420] overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-slate-100 tracking-wide">
            Study Notes &amp; Memory
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            <span className="font-mono-tabular">{counts.all}</span> saved · স্মৃতি ও লক্ষ্য
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import memory JSON"
            aria-label="Import memory JSON"
            className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition-colors"
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            title="Export memory JSON"
            aria-label="Export memory JSON"
            className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition-colors"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="px-4 py-3 border-b border-slate-800/80 space-y-2.5">
        <div
          role="tablist"
          aria-label="Memory categories"
          className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#070B12] border border-slate-800/80"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'fact', label: 'Facts' },
              { id: 'goal', label: 'Goals' },
              { id: 'note', label: 'Notes' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilter(tab.id);
                  if (tab.id !== 'all') setNewCategory(tab.id);
                }}
                className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-[#131E30] text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search facts, goals, notes..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#070B12] border border-slate-800 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
        </div>

        {importError && <p className="text-xs text-rose-400">{importError}</p>}
      </div>

      {/* Add Memory Form */}
      <form onSubmit={handleAdd} className="px-4 py-3 border-b border-slate-800/80 space-y-2">
        <div className="flex items-center gap-2">
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            aria-label="New memory category"
            className="px-2.5 py-1.5 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/60"
          >
            <option value="fact">Fact · তথ্য</option>
            <option value="goal">Goal · লক্ষ্য</option>
            <option value="note">Note · নোট</option>
          </select>
          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Add fact, goal, or study note..."
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
          <button
            type="submit"
            disabled={!newContent.trim()}
            aria-label="Save memory item"
            className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 disabled:opacity-40 transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* Memory List */}
      <div className="flex-1 overflow-y-auto obsidian-scroll divide-y divide-slate-800/60">
        {filtered.length === 0 ? (
          <div className="px-5 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">No memories match</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Add an entry above, or ask মিজান in chat to remember facts, daily goals, and study notes automatically.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const cat = CATEGORY_LABELS[item.category];
            const isEditing = editingId === item.id;
            const dateStr = new Date(item.updatedAt).toLocaleDateString([], {
              month: 'short',
              day: 'numeric',
            });

            return (
              <div
                key={item.id}
                className="px-4 py-3 hover:bg-slate-800/25 transition-colors group"
              >
                <div className="flex items-start gap-2.5">
                  {item.category === 'goal' && (
                    <button
                      type="button"
                      onClick={() => onToggleGoal(item.id)}
                      aria-label={item.completed ? 'Mark goal incomplete' : 'Mark goal complete'}
                      className="mt-0.5 text-slate-400 hover:text-cyan-300 transition-colors shrink-0"
                    >
                      {item.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <span
                        className={
                          item.category === 'goal' && item.completed
                            ? 'text-emerald-400'
                            : item.category === 'fact'
                              ? 'text-cyan-300'
                              : 'text-slate-300'
                        }
                      >
                        {cat.en}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{cat.bn}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{dateStr}</span>
                      {item.source === 'ai' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-cyan-400/80">AI synced</span>
                        </>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-1.5 mt-1">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(item.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 min-w-0 px-2 py-1 rounded bg-[#070B12] border border-cyan-500/50 text-xs text-slate-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitEdit(item.id)}
                          aria-label="Save edit"
                          className="p-1 text-emerald-400 hover:bg-slate-800 rounded"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel edit"
                          className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p
                        className={`text-[13px] leading-relaxed break-words ${
                          item.category === 'goal' && item.completed
                            ? 'line-through text-slate-500'
                            : 'text-slate-200'
                        }`}
                      >
                        {item.content}
                      </p>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label="Edit memory"
                        className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(item.id)}
                        aria-label="Delete memory"
                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
