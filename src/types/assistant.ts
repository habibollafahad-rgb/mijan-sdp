export type PersonaId = 'companion' | 'mentor' | 'minimalist';

export type MemoryCategory = 'fact' | 'goal' | 'note';

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type AppTab = 'dashboard' | 'study-plan' | 'memory';

export type StudyMood = 'focused' | 'curious' | 'tired' | 'stressed';

export interface StudentProfile {
  name: string;
  classOrCourse: string;
  favoriteSubjects: string;
}

export interface DailyGoal {
  id: string;
  text: string;
  completed: boolean;
}

export interface StudyTask {
  id: string;
  dayLabel: string;
  timeSlot: string;
  subject: string;
  topic: string;
  isBreak: boolean;
  breakReminder?: string;
  completed: boolean;
}

export interface StudyPlan {
  id: string;
  title: string;
  subjects: string;
  examDate: string;
  dailyHours: number;
  scheduleType: 'daily' | 'weekly';
  tip: string;
  tasks: StudyTask[];
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  completed?: boolean;
  createdAt: string;
  updatedAt: string;
  source?: 'user' | 'ai';
}

export interface MemoryMutation {
  action: 'save' | 'complete_goal' | 'delete';
  category?: MemoryCategory;
  content?: string;
  id?: string;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  persona: PersonaId;
  timestamp: string;
  memoryMutations?: MemoryMutation[];
  error?: boolean;
}

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category?: string;
  labels?: Record<string, string>;
}

export interface UserSettings {
  geminiApiKey: string;
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;
  autoSpeak: boolean;
  speechLang: 'auto' | 'bn-BD' | 'en-US';
  speechRate: number;
  voicePitch: number;
}

export interface PersonaConfig {
  id: PersonaId;
  name: string;
  shortName: string;
  bengaliLabel: string;
  description: string;
  voiceStability: number;
  voiceSimilarity: number;
  coreRingSpeed: number;
  coreFilamentCount: number;
}

export const PERSONAS: Record<PersonaId, PersonaConfig> = {
  companion: {
    id: 'companion',
    name: 'Friendly Companion',
    shortName: 'Friendly',
    bengaliLabel: 'বন্ধুত্বপূর্ণ সঙ্গী',
    description: 'Warm, supportive & encouraging study buddy',
    voiceStability: 0.45,
    voiceSimilarity: 0.78,
    coreRingSpeed: 1.0,
    coreFilamentCount: 3,
  },
  mentor: {
    id: 'mentor',
    name: 'Study Helper & Mentor',
    shortName: 'Study Mentor',
    bengaliLabel: 'অধ্যয়ন মেন্টর',
    description: 'Step-by-step breakdowns, examples & visual diagrams',
    voiceStability: 0.62,
    voiceSimilarity: 0.82,
    coreRingSpeed: 1.2,
    coreFilamentCount: 4,
  },
  minimalist: {
    id: 'minimalist',
    name: 'Quick & Concise',
    shortName: 'Concise',
    bengaliLabel: 'সংক্ষিপ্ত উত্তর',
    description: 'Short, factual, strictly to-the-point answers',
    voiceStability: 0.78,
    voiceSimilarity: 0.72,
    coreRingSpeed: 0.75,
    coreFilamentCount: 2,
  },
};

export const DEFAULT_ELEVENLABS_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';

export const DEFAULT_SETTINGS: UserSettings = {
  geminiApiKey: '',
  elevenLabsApiKey: '',
  elevenLabsVoiceId: DEFAULT_ELEVENLABS_VOICE_ID,
  autoSpeak: true,
  speechLang: 'auto',
  speechRate: 1.0,
  voicePitch: 1.0,
};

export const DEFAULT_PROFILE: StudentProfile = {
  name: 'মিজান',
  classOrCourse: '',
  favoriteSubjects: '',
};

export const STARTER_DAILY_GOALS: DailyGoal[] = [
  { id: 'dg-1', text: 'মূল অধ্যায়ের নোট রিভিশন দেওয়া', completed: false },
  { id: 'dg-2', text: '২টি অনুশীলন সমস্যা সমাধান করা', completed: false },
  { id: 'dg-3', text: 'আজকের পড়ার সারসংক্ষেপ লেখা', completed: false },
];

export const STARTER_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-user-name',
    category: 'fact',
    content: 'ব্যবহারকারীর নাম মিজান (Mizan), যিনি বাংলা ও ইংরেজি উভয় ভাষায় পড়াশোনা ও কথা বলতে ভালোবাসেন।',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: 'user',
  },
  {
    id: 'mem-note-1',
    category: 'note',
    content: 'কঠিন অধ্যায়গুলো ছোট ছোট ধাপে ভেঙে উদাহরণসহ পড়লে দ্রুত মনে থাকে।',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: 'ai',
  },
];
