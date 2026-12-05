import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Award, GraduationCap, Mail, UserRound } from 'lucide-react';
import { ScrollReveal } from '@/src/components/motion/RevealPrimitives';
import {
  DEVELOPER_TEAM,
  FACULTY_MENTOR,
  PROJECT_CREDITS,
  type DeveloperMember,
} from '@/src/lib/credits';

function DeveloperProfileCard({
  member,
  index,
}: {
  member: DeveloperMember;
  index: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const initials = member.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: 0.55,
        delay: index * 0.1,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="group glass-card glass-card-hover rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row gap-6 items-start sm:items-stretch"
    >
      {/* Portrait Container */}
      <div className="relative w-full sm:w-44 md:w-48 aspect-[4/5] sm:aspect-auto sm:min-h-[220px] rounded-xl overflow-hidden bg-slate-900/90 border border-white/10 shadow-lg shadow-black/40 shrink-0">
        {!imgFailed ? (
          <>
            <img
              src={member.photo}
              alt={member.photoAlt}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className={`w-full h-full object-cover ${member.photoPosition} transition-transform duration-500 ease-out group-hover:scale-[1.04]`}
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070D]/45 via-transparent to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-cyan-500/15 via-slate-900 to-violet-500/15 p-4 text-center">
            <span className="font-display text-2xl font-bold text-cyan-200">{initials}</span>
            <span className="text-xs text-slate-400">{member.name}</span>
          </div>
        )}
      </div>

      {/* Details Column */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-wide text-cyan-300">
              {member.role}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              {member.name}
            </h3>
            <p className="text-xs text-slate-400">{member.department}</p>
          </div>

          <p className="text-sm text-slate-300/90 leading-relaxed">
            {member.focus}
          </p>
        </div>

        <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>Enrollment</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono-tabular font-medium text-slate-200">
              {member.enrollment}
            </span>
          </div>

          <a
            href={`mailto:${member.email}`}
            className="inline-flex items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md py-1 max-w-full"
          >
            <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{member.email}</span>
          </a>
        </div>
      </div>
    </motion.article>
  );
}

export function DevelopersSection() {
  const prefersReducedMotion = useReducedMotion();
  const [mentorImgFailed, setMentorImgFailed] = useState(false);

  return (
    <section
      id="developers"
      aria-labelledby="developers-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 scroll-mt-24"
    >
      {/* Section Header */}
      <ScrollReveal variant="fade-up" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-cyan-300 uppercase">
            {PROJECT_CREDITS.program}
          </p>
          <h2
            id="developers-heading"
            className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight"
          >
            Developers &amp; Academic Mentorship
          </h2>
          <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
            {PROJECT_CREDITS.acknowledgment}
          </p>
        </div>
        <p className="text-xs text-slate-400 font-medium shrink-0">
          {PROJECT_CREDITS.institution}
        </p>
      </ScrollReveal>

      {/* Two Developer Profile Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {DEVELOPER_TEAM.map((member, idx) => (
          <DeveloperProfileCard key={member.id} member={member} index={idx} />
        ))}
      </div>

      {/* Separate Distinguished Faculty Mentor Card */}
      <motion.article
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{
          duration: 0.55,
          delay: 0.14,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="group glass-card glass-card-hover rounded-2xl p-6 sm:p-8 border border-amber-400/20 flex flex-col md:flex-row items-start md:items-center gap-6 sm:gap-8"
      >
        {/* Faculty Mentor Portrait */}
        <div className="relative w-32 sm:w-36 aspect-[4/5] rounded-xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#131C31] to-[#1E1B3A] border border-amber-300/25 shadow-lg shadow-black/40 flex items-center justify-center shrink-0">
          {!mentorImgFailed ? (
            <>
              <img
                src={FACULTY_MENTOR.photo}
                alt={FACULTY_MENTOR.photoAlt}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setMentorImgFailed(true)}
                className={`w-full h-full object-cover ${FACULTY_MENTOR.photoPosition} transition-transform duration-300 ease-out group-hover:scale-[1.03]`}
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070D]/40 via-transparent to-transparent"
                aria-hidden="true"
              />
            </>
          ) : (
            <div className="w-16 h-16 rounded-full bg-white/[0.05] border border-amber-300/25 flex items-center justify-center text-amber-200 shadow-inner">
              <UserRound className="w-7 h-7" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Mentor Details */}
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              {FACULTY_MENTOR.role}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-slate-300">{FACULTY_MENTOR.designation}</span>
          </div>

          <div>
            <h3 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
              {FACULTY_MENTOR.name}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 flex items-start sm:items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <span>
                {FACULTY_MENTOR.department} · {FACULTY_MENTOR.institution}
              </span>
            </p>
          </div>

          <p className="text-sm text-slate-300/90 leading-relaxed max-w-3xl">
            {FACULTY_MENTOR.guidanceNote}
          </p>
        </div>
      </motion.article>
    </section>
  );
}
