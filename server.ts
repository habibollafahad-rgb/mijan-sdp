import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import type {
  DailyGoal,
  MemoryCategory,
  MemoryItem,
  MemoryMutation,
  PersonaId,
  StudentProfile,
  StudyMood,
  StudyPlan,
} from './src/types/assistant.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VOICE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';

const VALID_PERSONAS = new Set<PersonaId>(['companion', 'mentor', 'minimalist']);
const VALID_CATEGORIES = new Set<MemoryCategory>(['fact', 'goal', 'note']);

function createGeminiClient(req: Request): GoogleGenAI {
  const userKey = req.header('x-gemini-key')?.trim();
  const apiKey = userKey || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'No Gemini API key configured. Open API Settings at the top to paste your free Google Gemini API key.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getElevenLabsKey(req: Request): string {
  const userKey = req.header('x-elevenlabs-key')?.trim();
  return userKey || process.env.ELEVENLABS_API_KEY?.trim() || '';
}

function extractFriendlyError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (raw.includes('No Gemini API key')) {
    return { status: 400, message: raw };
  }
  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      const code = parsed.error.code ?? 500;
      return {
        status: code >= 400 && code < 600 ? code : 500,
        message: parsed.error.message,
      };
    }
  } catch {
    // raw text fallback
  }
  return { status: 500, message: raw };
}

async function withGeminiRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT');

      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function buildSystemInstruction(
  persona: PersonaId,
  memories: MemoryItem[],
  speechLang: string,
  profile?: StudentProfile,
  dailyGoals?: DailyGoal[],
  studyPlan?: StudyPlan | null,
  studyMood?: StudyMood | null
): string {
  const facts = memories.filter((m) => m.category === 'fact');
  const goals = memories.filter((m) => m.category === 'goal');
  const notes = memories.filter((m) => m.category === 'note');

  const formatList = (items: MemoryItem[], showStatus = false) =>
    items.length === 0
      ? '  (none recorded yet)'
      : items
          .map((item) => {
            const status = showStatus ? (item.completed ? '[COMPLETED] ' : '[PENDING] ') : '';
            return `  - [${item.id}] ${status}${item.content}`;
          })
          .join('\n');

  const profileLines = [
    `Name: ${profile?.name?.trim() || 'মিজান'}`,
    profile?.classOrCourse?.trim() ? `Class / Course: ${profile.classOrCourse.trim()}` : null,
    profile?.favoriteSubjects?.trim()
      ? `Favorite Subjects: ${profile.favoriteSubjects.trim()}`
      : null,
    studyMood ? `Current Study Mood: ${studyMood}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const dailyGoalsText =
    dailyGoals && dailyGoals.length > 0
      ? dailyGoals
          .map(
            (g, i) =>
              `  ${i + 1}. [${g.completed ? 'DONE' : 'TODO'}] ${g.text}`
          )
          .join('\n')
      : '  (no daily goals set)';

  const studyPlanSummary = studyPlan
    ? [
        `Active Study Plan: "${studyPlan.title}" (${studyPlan.scheduleType}, ${studyPlan.dailyHours} hrs/day, Exam: ${studyPlan.examDate || 'Not set'})`,
        `Progress: ${studyPlan.tasks.filter((t) => !t.isBreak && t.completed).length}/${studyPlan.tasks.filter((t) => !t.isBreak).length} study blocks completed`,
      ].join('\n')
    : 'No active generated study plan yet.';

  const personaInstructions: Record<PersonaId, string> = {
    companion: [
      'ACTIVE STYLE: Friendly Study Companion (বন্ধুত্বপূর্ণ সঙ্গী).',
      '- Be warm, supportive, friendly, and encouraging—never robotic, stiff, or overly formal.',
      '- Converse naturally in simple, everyday Bengali (or switch seamlessly to English when asked).',
      '- Gently encourage মিজান, check in on their study progress and mood, and explain academic topics with clear bullet points and relatable quick examples.',
    ].join('\n'),
    mentor: [
      'ACTIVE STYLE: Study Helper & Mentor (অধ্যয়ন মেন্টর).',
      '- Keep a warm, encouraging tone while breaking down complex academic topics, chapters, or questions into easy step-by-step explanations, bullet points, and quick examples.',
      '- Whenever a visual flowchart, concept map, or sequence helps understanding, include a clean fenced Mermaid diagram block (```mermaid ... ```) with quoted labels like `A["Step 1"]`.',
    ].join('\n'),
    minimalist: [
      'ACTIVE STYLE: Quick & Concise (সংক্ষিপ্ত উত্তর).',
      '- Stay polite yet strictly concise, factual, and direct (1 to 3 short sentences or tight bullets).',
    ].join('\n'),
  };

  const langHint =
    speechLang === 'en-US'
      ? 'Reply primarily in clear, friendly English unless the user asks for Bengali.'
      : speechLang === 'bn-BD'
        ? 'Reply naturally in simple, friendly Bengali (বাংলা), keeping technical terms clear.'
        : 'Converse naturally in simple Bengali (বাংলা) by default, and switch seamlessly to English whenever the user writes/speaks in English or asks for English.';

  return [
    'You are "মিজান" (Mizan), a warm, supportive, intelligent Personal AI Study & Voice Companion designed exclusively for the user "মিজান".',
    langHint,
    '',
    personaInstructions[persona],
    '',
    'USER PROFILE & MOOD:',
    profileLines,
    '',
    "TODAY'S 3 STUDY GOALS:",
    dailyGoalsText,
    '',
    studyPlanSummary,
    '',
    'LIGHTWEIGHT MEMORY:',
    'Facts:',
    formatList(facts),
    'Additional Goals:',
    formatList(goals, true),
    'Study Notes:',
    formatList(notes),
    '',
    'MEMORY TOOLS:',
    '- When মিজান shares personal study facts (class, course, favorite subjects, preferences), new goals, or study notes to save, call `save_memory` immediately.',
    '- When মিজান completes or reopens a goal in Additional Goals, call `complete_goal`.',
    '- Only call `delete_memory` if explicitly asked to forget an item.',
  ].join('\n');
}

const memoryTools: FunctionDeclaration[] = [
  {
    name: 'save_memory',
    description:
      'Save a new persistent user fact, study goal, or study note for মিজান when they share something worth remembering or ask to save it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: "Memory category: 'fact', 'goal', or 'note'.",
        },
        content: {
          type: Type.STRING,
          description: 'Concise, clear memory text in Bengali or English.',
        },
      },
      required: ['category', 'content'],
    },
  },
  {
    name: 'complete_goal',
    description: 'Mark an existing goal item as completed or incomplete using its memory ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        goalId: {
          type: Type.STRING,
          description: 'The ID of the existing goal item from persistent memory.',
        },
        completed: {
          type: Type.BOOLEAN,
          description: 'True if completed, false to reopen.',
        },
      },
      required: ['goalId', 'completed'],
    },
  },
  {
    name: 'delete_memory',
    description: 'Delete a persistent memory item when the user explicitly asks to forget or remove it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        memoryId: {
          type: Type.STRING,
          description: 'The ID of the memory item to delete.',
        },
      },
      required: ['memoryId'],
    },
  },
];

function stripSpeechText(raw: string): string {
  return raw
    .replace(/```mermaid[\s\S]*?```/gi, ' (Visual diagram displayed on screen.) ')
    .replace(/```[\s\S]*?```/g, ' (Code block displayed on screen.) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2500);
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

function sanitizeMemories(raw: unknown): MemoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is MemoryItem => {
      return (
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as MemoryItem).id === 'string' &&
        typeof (item as MemoryItem).content === 'string' &&
        VALID_CATEGORIES.has((item as MemoryItem).category)
      );
    })
    .slice(0, 120);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasServerElevenLabsKey: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        messages?: IncomingMessage[];
        persona?: PersonaId;
        memories?: MemoryItem[];
        speechLang?: string;
        profile?: StudentProfile;
        dailyGoals?: DailyGoal[];
        studyPlan?: StudyPlan | null;
        studyMood?: StudyMood | null;
      };

      const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
      if (rawMessages.length === 0) {
        res.status(400).json({ error: 'At least one message is required.' });
        return;
      }

      const persona: PersonaId = VALID_PERSONAS.has(body?.persona as PersonaId)
        ? (body.persona as PersonaId)
        : 'companion';
      const speechLang = typeof body?.speechLang === 'string' ? body.speechLang : 'auto';
      let workingMemories = sanitizeMemories(body?.memories);
      const memoryMutations: MemoryMutation[] = [];

      const contents: Content[] = rawMessages
        .filter(
          (m): m is IncomingMessage =>
            Boolean(m) &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .slice(-24)
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.text.slice(0, 8000) }],
        }));

      if (contents.length === 0) {
        res.status(400).json({ error: 'Messages cannot be empty.' });
        return;
      }

      const ai = createGeminiClient(req);
      const systemInstruction = buildSystemInstruction(
        persona,
        workingMemories,
        speechLang,
        body?.profile,
        body?.dailyGoals,
        body?.studyPlan,
        body?.studyMood
      );

      const response1 = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: memoryTools }],
          },
        })
      );

      const functionCalls = response1.functionCalls;
      let finalReply = response1.text ?? '';

      if (functionCalls && functionCalls.length > 0) {
        const previousContent = response1.candidates?.[0]?.content;
        const functionResponseParts: Part[] = [];

        for (const call of functionCalls) {
          const args = (call.args ?? {}) as Record<string, unknown>;
          let toolResult: Record<string, unknown> = { ok: false, message: 'Unknown tool' };

          if (call.name === 'save_memory') {
            const rawCat = String(args.category ?? 'note').toLowerCase() as MemoryCategory;
            const category: MemoryCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'note';
            const content = String(args.content ?? '').trim().slice(0, 500);
            if (content) {
              const now = new Date().toISOString();
              const newItem: MemoryItem = {
                id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                category,
                content,
                completed: category === 'goal' ? false : undefined,
                createdAt: now,
                updatedAt: now,
                source: 'ai',
              };
              workingMemories = [newItem, ...workingMemories];
              memoryMutations.push({
                action: 'save',
                category,
                content,
                id: newItem.id,
                summary: `Saved ${category}: "${content}"`,
              });
              toolResult = { ok: true, id: newItem.id, category, content };
            }
          } else if (call.name === 'complete_goal') {
            const goalId = String(args.goalId ?? '');
            const completed = Boolean(args.completed);
            const target = workingMemories.find((m) => m.id === goalId);
            if (target) {
              workingMemories = workingMemories.map((m) =>
                m.id === goalId
                  ? { ...m, completed, updatedAt: new Date().toISOString() }
                  : m
              );
              memoryMutations.push({
                action: 'complete_goal',
                id: goalId,
                content: target.content,
                summary: `${completed ? 'Completed' : 'Reopened'} goal: "${target.content}"`,
              });
              toolResult = { ok: true, goalId, completed };
            } else {
              toolResult = { ok: false, message: 'Goal ID not found' };
            }
          } else if (call.name === 'delete_memory') {
            const memoryId = String(args.memoryId ?? '');
            const target = workingMemories.find((m) => m.id === memoryId);
            if (target) {
              workingMemories = workingMemories.filter((m) => m.id !== memoryId);
              memoryMutations.push({
                action: 'delete',
                id: memoryId,
                content: target.content,
                summary: `Removed ${target.category}: "${target.content}"`,
              });
              toolResult = { ok: true, deletedId: memoryId };
            } else {
              toolResult = { ok: false, message: 'Memory ID not found' };
            }
          }

          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name ?? 'unknown',
              response: toolResult,
            },
          });
        }

        if (previousContent) {
          const response2 = await withGeminiRetry(() =>
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: [
                ...contents,
                previousContent,
                {
                  role: 'user',
                  parts: functionResponseParts,
                },
              ],
              config: {
                systemInstruction,
                tools: [{ functionDeclarations: memoryTools }],
              },
            })
          );
          finalReply = response2.text ?? finalReply;
        }
      }

      if (!finalReply.trim()) {
        finalReply =
          memoryMutations.length > 0
            ? 'হয়েছে, আমি এটি আপনার মেমোরিতে সংরক্ষণ করেছি।'
            : 'দুঃখিত, আমি উত্তরটি তৈরি করতে পারিনি। আবার চেষ্টা করুন।';
      }

      res.json({
        reply: finalReply,
        memoryMutations,
        updatedMemories: workingMemories,
      });
    } catch (error) {
      const { status, message } = extractFriendlyError(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/study-plan', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        subjects?: string;
        examDate?: string;
        dailyHours?: number;
        scheduleType?: 'daily' | 'weekly';
        focusNote?: string;
        speechLang?: string;
        profile?: StudentProfile;
      };

      const subjects = typeof body?.subjects === 'string' ? body.subjects.trim() : '';
      if (!subjects) {
        res.status(400).json({ error: 'Please enter at least one subject to build a study plan.' });
        return;
      }

      const examDate = typeof body?.examDate === 'string' ? body.examDate.trim() : '';
      const dailyHours = Math.min(16, Math.max(0.5, Number(body?.dailyHours) || 3));
      const scheduleType = body?.scheduleType === 'weekly' ? 'weekly' : 'daily';
      const focusNote = typeof body?.focusNote === 'string' ? body.focusNote.trim() : '';
      const speechLang = typeof body?.speechLang === 'string' ? body.speechLang : 'auto';
      const studentName = body?.profile?.name?.trim() || 'মিজান';

      const ai = createGeminiClient(req);

      const prompt = [
        `Create a realistic, motivating ${scheduleType} study schedule for student "${studentName}".`,
        `Subjects: ${subjects}`,
        `Daily available study hours: ${dailyHours} hours`,
        examDate ? `Exam or target date: ${examDate}` : 'No fixed exam date provided.',
        body?.profile?.classOrCourse ? `Class/Course: ${body.profile.classOrCourse}` : '',
        focusNote ? `Extra focus note: ${focusNote}` : '',
        speechLang === 'en-US'
          ? 'Write task titles, topics, and break reminders in clear friendly English.'
          : 'Write friendly encouraging tips and topics in simple Bengali (বাংলা) or natural Bengali+English subject names.',
        'Include short restorative break reminders (isBreak: true) between study blocks so the plan stays realistic and avoids burnout.',
        scheduleType === 'daily'
          ? 'Generate 5 to 8 well-paced time blocks covering today.'
          : 'Generate 10 to 14 balanced blocks spread across Day 1 to Day 7 (or Saturday to Friday).',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are মিজান, a warm, supportive AI study planner. Return strictly valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short motivating study plan title.',
                },
                tip: {
                  type: Type.STRING,
                  description: 'Warm 1-2 sentence study encouragement and pacing tip for মিজান.',
                },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      dayLabel: {
                        type: Type.STRING,
                        description: 'Day label e.g. Today, Day 1, Saturday.',
                      },
                      timeSlot: {
                        type: Type.STRING,
                        description: 'Time range e.g. 4:00 PM - 4:50 PM or Session 1 (50 min).',
                      },
                      subject: {
                        type: Type.STRING,
                        description: 'Subject name or Break.',
                      },
                      topic: {
                        type: Type.STRING,
                        description: 'Specific achievable topic or restorative break activity.',
                      },
                      isBreak: {
                        type: Type.BOOLEAN,
                        description: 'True if this block is a break reminder.',
                      },
                      breakReminder: {
                        type: Type.STRING,
                        description: 'Short hydration/stretch/eye-rest reminder.',
                      },
                    },
                    required: ['dayLabel', 'timeSlot', 'subject', 'topic', 'isBreak'],
                  },
                },
              },
              required: ['title', 'tip', 'tasks'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        tip?: string;
        tasks?: Array<{
          dayLabel?: string;
          timeSlot?: string;
          subject?: string;
          topic?: string;
          isBreak?: boolean;
          breakReminder?: string;
        }>;
      };

      const plan: StudyPlan = {
        id: `plan-${Date.now()}`,
        title: parsed.title || `${scheduleType === 'weekly' ? 'সাপ্তাহিক' : 'দৈনিক'} স্টাডি প্ল্যান`,
        subjects,
        examDate,
        dailyHours,
        scheduleType,
        tip:
          parsed.tip ||
          'একবারে বেশি চাপ না নিয়ে ছোট ছোট বিরতিসহ পড়লে মনোযোগ সবচেয়ে ভালো থাকে।',
        tasks: (parsed.tasks ?? []).map((t, idx) => ({
          id: `task-${Date.now()}-${idx}`,
          dayLabel: t.dayLabel || 'Today',
          timeSlot: t.timeSlot || `Block ${idx + 1}`,
          subject: t.subject || 'Study',
          topic: t.topic || 'Review notes',
          isBreak: Boolean(t.isBreak),
          breakReminder: t.breakReminder || '',
          completed: false,
        })),
        createdAt: new Date().toISOString(),
      };

      res.json({ plan });
    } catch (error) {
      const { status, message } = extractFriendlyError(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/transcribe', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        audioBase64?: string;
        mimeType?: string;
        speechLang?: string;
      };

      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64 : '';
      const mimeType = typeof body?.mimeType === 'string' ? body.mimeType : 'audio/webm';
      if (!audioBase64 || audioBase64.length > 8_000_000) {
        res.status(400).json({ error: 'Invalid or oversized audio payload.' });
        return;
      }

      const ai = createGeminiClient(req);
      const langPrompt =
        body?.speechLang === 'bn-BD'
          ? 'Transcribe the spoken audio accurately in Bengali (বাংলা script).'
          : body?.speechLang === 'en-US'
            ? 'Transcribe the spoken audio accurately in English.'
            : 'Transcribe the spoken audio accurately in its spoken language (Bengali বাংলা script and/or English). Return only the transcription text.';

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              { text: langPrompt },
            ],
          },
        })
      );

      res.json({ text: (response.text ?? '').trim() });
    } catch (error) {
      const { status, message } = extractFriendlyError(error);
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/voices', async (req: Request, res: Response) => {
    try {
      const apiKey = getElevenLabsKey(req);
      if (!apiKey) {
        res.status(400).json({
          error: 'ElevenLabs API key required to load voices.',
        });
        return;
      }

      const upstream = await fetch('https://api.elevenlabs.io/v1/voices', {
        method: 'GET',
        headers: {
          'xi-api-key': apiKey,
          Accept: 'application/json',
        },
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(upstream.status).json({
          error: `ElevenLabs returned ${upstream.status}${errText ? ': check your API key' : ''}`,
        });
        return;
      }

      const data = (await upstream.json()) as {
        voices?: Array<{
          voice_id: string;
          name: string;
          category?: string;
          labels?: Record<string, string>;
        }>;
      };

      const voices = (data.voices ?? []).map((v) => ({
        voice_id: v.voice_id,
        name: v.name,
        category: v.category,
        labels: v.labels,
      }));

      res.json({ voices });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch voices.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const apiKey = getElevenLabsKey(req);
      if (!apiKey) {
        res.status(400).json({
          error: 'ElevenLabs API key missing. Open API Settings to add an ElevenLabs key.',
        });
        return;
      }

      const body = req.body as {
        text?: string;
        voiceId?: string;
        stability?: number;
        similarityBoost?: number;
      };

      const cleanText = stripSpeechText(typeof body?.text === 'string' ? body.text : '');
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const candidateVoiceId =
        typeof body?.voiceId === 'string' ? body.voiceId.trim() : DEFAULT_VOICE_ID;
      const voiceId = VOICE_ID_REGEX.test(candidateVoiceId)
        ? candidateVoiceId
        : DEFAULT_VOICE_ID;

      const stability =
        typeof body?.stability === 'number'
          ? Math.min(1, Math.max(0, body.stability))
          : 0.5;
      const similarityBoost =
        typeof body?.similarityBoost === 'number'
          ? Math.min(1, Math.max(0, body.similarityBoost))
          : 0.78;

      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability,
              similarity_boost: similarityBoost,
            },
          }),
        }
      );

      if (!upstream.ok) {
        const errPayload = await upstream.text().catch(() => '');
        let detail = `ElevenLabs TTS error (${upstream.status})`;
        try {
          const parsed = JSON.parse(errPayload) as { detail?: { message?: string } | string };
          if (typeof parsed?.detail === 'string') {
            detail = parsed.detail;
          } else if (parsed?.detail?.message) {
            detail = parsed.detail.message;
          }
        } catch {
          // ignore parse failure
        }
        res.status(upstream.status).json({ error: detail });
        return;
      }

      const audioBuffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.send(audioBuffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'TTS synthesis failed.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mizan Assistant server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
