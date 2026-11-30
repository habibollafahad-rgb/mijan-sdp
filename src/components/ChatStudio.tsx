import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  RotateCcw,
  SendHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PERSONAS, type ChatMessage, type PersonaId, type VoiceState } from '../types/assistant';
import { MermaidDiagram } from './MermaidDiagram';

interface ChatStudioProps {
  messages: ChatMessage[];
  persona: PersonaId;
  voiceState: VoiceState;
  autoSpeak: boolean;
  speakingMessageId: string | null;
  isSending: boolean;
  onSendMessage: (text: string) => void;
  onToggleMic: () => void;
  onToggleAutoSpeak: () => void;
  onSpeakMessage: (text: string, messageId: string) => void;
  onStopSpeaking: () => void;
  onClearChat: () => void;
}

const STARTER_PROMPTS: Record<PersonaId, string[]> = {
  companion: [
    'হ্যালো মিজান! আজকের পড়া শুরু করার জন্য আমাকে একটু সহজভাবে গাইড করো।',
    'Explain a tough topic step by step with simple bullet points and examples.',
    'আজ আমার ৩টি স্টাডি গোল কীভাবে সাজালে সবচেয়ে ভালো হবে?',
  ],
  mentor: [
    'নিউটনের গতিসূত্রগুলো সহজ উদাহরণ ও ডায়াগ্রামসহ বুঝিয়ে দাও।',
    'Explain how HTTP & REST APIs work step by step with a visual diagram.',
    'একটি পরীক্ষার অধ্যায় দ্রুত রিভিশন দেওয়ার সহজ কৌশল বলো।',
  ],
  minimalist: [
    'Give 3 quick tips to avoid study distractions.',
    'আজকের বাকি স্টাডি গোলগুলো সংক্ষেপে বলো।',
    'Summarize the key points of Photosynthesis in 4 bullets.',
  ],
};

export function ChatStudio({
  messages,
  persona,
  voiceState,
  autoSpeak,
  speakingMessageId,
  isSending,
  onSendMessage,
  onToggleMic,
  onToggleAutoSpeak,
  onSpeakMessage,
  onStopSpeaking,
  onClearChat,
}: ChatStudioProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const personaCfg = PERSONAS[persona];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1800);
    } catch {
      // clipboard blocked fallback ignored cleanly
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section className="flex flex-col h-full bg-[#0D1420] border-l border-slate-800/80 overflow-hidden">
      {/* Studio Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 tracking-wide truncate">
            Live Conversation
          </h2>
          <p className="text-xs text-slate-400 truncate">
            বাংলা &amp; English · {personaCfg.shortName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            title={autoSpeak ? 'Auto-speak enabled' : 'Auto-speak muted'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              autoSpeak
                ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                : 'bg-[#070B12] text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{autoSpeak ? 'Voice On' : 'Muted'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              title="Reset conversation"
              aria-label="Reset conversation"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto obsidian-scroll px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-start gap-4 px-2">
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-slate-100">
                কথা বলুন অথবা লিখুন, মিজান
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {personaCfg.description}. Ask anything in Bengali or English—I remember your goals, facts, and notes automatically.
              </p>
            </div>

            <div className="w-full space-y-2">
              <p className="text-[11px] font-medium text-slate-500">Suggested prompts</p>
              {STARTER_PROMPTS[persona].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#070B12] border border-slate-800/90 hover:border-cyan-500/45 text-xs text-slate-200 leading-relaxed transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSpeakingThis = speakingMessageId === msg.id && voiceState === 'speaking';
            const timeLabel = new Date(msg.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={msg.id}
                className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
                  <span className={isUser ? 'text-slate-300' : 'text-cyan-300'}>
                    {isUser ? 'মিজান (You)' : 'মিজান AI'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{timeLabel}</span>
                  {!isUser && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{PERSONAS[msg.persona].shortName}</span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed ${
                    isUser
                      ? 'bg-[#12263A] border border-cyan-500/25 text-slate-100'
                      : msg.error
                        ? 'bg-rose-950/30 border border-rose-500/40 text-rose-200'
                        : 'bg-[#070B12] border border-slate-800/90 text-slate-200'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  ) : (
                    <div className="space-y-2 break-words">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
                          ul: ({ children }) => (
                            <ul className="list-disc pl-5 space-y-1">{children}</ul>
                          ),
                          ol: ({ children }) => (
                            <ol className="list-decimal pl-5 space-y-1">{children}</ol>
                          ),
                          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                          h1: ({ children }) => (
                            <h3 className="text-sm font-semibold text-cyan-200 pt-1">{children}</h3>
                          ),
                          h2: ({ children }) => (
                            <h4 className="text-sm font-semibold text-cyan-200 pt-1">{children}</h4>
                          ),
                          h3: ({ children }) => (
                            <h5 className="text-xs font-semibold text-cyan-200 pt-1">{children}</h5>
                          ),
                          code: ({ className, children }) => {
                            const match = /language-(\w+)/.exec(className || '');
                            const lang = match?.[1]?.toLowerCase();
                            const codeStr = String(children).replace(/\n$/, '');

                            if (lang === 'mermaid') {
                              return <MermaidDiagram chart={codeStr} />;
                            }
                            if (className) {
                              return (
                                <pre className="my-2 p-3 rounded-lg bg-[#0D1420] border border-slate-800 overflow-x-auto text-xs font-mono-tabular text-cyan-100">
                                  <code>{codeStr}</code>
                                </pre>
                              );
                            }
                            return (
                              <code className="px-1.5 py-0.5 rounded bg-slate-800/90 text-cyan-200 font-mono-tabular text-xs">
                                {children}
                              </code>
                            );
                          },
                          table: ({ children }) => (
                            <div className="my-2 overflow-x-auto rounded-lg border border-slate-800">
                              <table className="w-full text-xs text-left">{children}</table>
                            </div>
                          ),
                          th: ({ children }) => (
                            <th className="px-3 py-2 bg-[#0D1420] text-slate-200 font-medium border-b border-slate-800">
                              {children}
                            </th>
                          ),
                          td: ({ children }) => (
                            <td className="px-3 py-2 border-b border-slate-800/60 text-slate-300">
                              {children}
                            </td>
                          ),
                        }}
                      >
                        {msg.text}
                      </ReactMarkdown>

                      {msg.memoryMutations && msg.memoryMutations.length > 0 && (
                        <div className="pt-2 mt-2 border-t border-slate-800/80 space-y-1">
                          {msg.memoryMutations.map((mut, idx) => (
                            <p key={idx} className="text-[11px] text-cyan-300/90">
                              Memory synced · {mut.summary}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!isUser && !msg.error && (
                  <div className="px-1 flex items-center gap-3">
                    {isSpeakingThis ? (
                      <button
                        type="button"
                        onClick={onStopSpeaking}
                        className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop audio</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSpeakMessage(msg.text, msg.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-cyan-300 transition-colors"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>Play voice</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.text)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-cyan-300 transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}

        {isSending && (
          <div className="flex flex-col items-start gap-1.5">
            <span className="text-[11px] text-cyan-300 px-1">মিজান AI</span>
            <div className="rounded-2xl px-4 py-3 bg-[#070B12] border border-slate-800/90 text-xs text-slate-400">
              Thinking...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-800/80 bg-[#0A101A]"
      >
        <div className="flex items-end gap-2 rounded-xl bg-[#070B12] border border-slate-800 focus-within:border-cyan-500/60 p-2">
          <button
            type="button"
            onClick={onToggleMic}
            disabled={isSending}
            title={voiceState === 'listening' ? 'Stop listening' : 'Speak in Bengali or English'}
            aria-label={voiceState === 'listening' ? 'Stop listening' : 'Start voice input'}
            className={`p-2 rounded-lg transition-colors shrink-0 ${
              voiceState === 'listening'
                ? 'bg-cyan-400 text-slate-950'
                : 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70'
            }`}
          >
            {voiceState === 'listening' ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="বাংলা বা ইংরেজিতে লিখুন..."
            className="flex-1 min-w-0 max-h-28 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none py-1.5"
          />

          <button
            type="submit"
            disabled={!input.trim() || isSending}
            aria-label="Send message"
            className="p-2 rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-40 disabled:hover:bg-cyan-500 transition-colors shrink-0"
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
