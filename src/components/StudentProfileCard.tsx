import { BookOpen, GraduationCap, User } from 'lucide-react';
import type { StudentProfile } from '../types/assistant';

interface StudentProfileCardProps {
  profile: StudentProfile;
  onChange: (next: StudentProfile) => void;
}

export function StudentProfileCard({ profile, onChange }: StudentProfileCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#0D1420] p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-slate-100">Student Profile</h2>
        <p className="text-xs text-slate-400">
          মিজান আপনার নাম, ক্লাস ও পছন্দের বিষয় মনে রাখবে এবং সেই অনুযায়ী পড়া বুঝিয়ে দেবে।
        </p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <label htmlFor="profile-name" className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span>Your Name</span>
          </label>
          <input
            id="profile-name"
            type="text"
            value={profile.name}
            onChange={(e) => onChange({ ...profile, name: e.target.value })}
            placeholder="মিজান"
            className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="profile-class" className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <GraduationCap className="w-3.5 h-3.5 text-cyan-400" />
            <span>Current Class / Course</span>
          </label>
          <input
            id="profile-class"
            type="text"
            value={profile.classOrCourse}
            onChange={(e) => onChange({ ...profile, classOrCourse: e.target.value })}
            placeholder="e.g. HSC Science / B.Sc. Computer Science"
            className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="profile-subjects" className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span>Favorite Subjects</span>
          </label>
          <input
            id="profile-subjects"
            type="text"
            value={profile.favoriteSubjects}
            onChange={(e) => onChange({ ...profile, favoriteSubjects: e.target.value })}
            placeholder="e.g. Physics, Math, Programming, English"
            className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
          />
        </div>
      </div>
    </div>
  );
}
