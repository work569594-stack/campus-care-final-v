import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Award, Github, GraduationCap, Linkedin, Mail, UserRound } from 'lucide-react';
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
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: 0.55,
        delay: index * 0.08,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="group bg-[#0A0A0A] border border-[#FBF3EC]/15 hover:border-[#FBF3EC]/45 p-6 sm:p-7 flex flex-col sm:flex-row gap-6 items-start sm:items-stretch transition-colors"
    >
      <div className="relative w-full sm:w-44 aspect-[4/5] sm:aspect-auto sm:min-h-[220px] overflow-hidden bg-[#121212] border border-[#FBF3EC]/15 shrink-0">
        {!imgFailed ? (
          <img
            src={member.photo}
            alt={member.photoAlt}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover ${member.photoPosition} grayscale-[22%] group-hover:grayscale-0 transition-all duration-500`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-4 text-center">
            <span className="font-editorial text-2xl text-[#FBF3EC]">{initials}</span>
            <span className="text-xs text-[#9A9690]">{member.name}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-5">
        <div className="space-y-2.5">
          <div className="space-y-1">
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#9A9690]">
              {member.role}
            </p>
            <h3 className="font-editorial text-2xl text-[#FBF3EC] tracking-tight">
              {member.name}
            </h3>
            <p className="font-grotesque text-xs text-[#9A9690]">{member.department}</p>
          </div>
          <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed">{member.focus}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={member.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#FBF3EC]/20 hover:bg-[#FBF3EC] hover:text-[#0A0A0A] font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] transition-colors"
            >
              <Linkedin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>LinkedIn</span>
            </a>
            {member.github && (
              <a
                href={member.github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#FBF3EC]/20 hover:bg-[#FBF3EC] hover:text-[#0A0A0A] font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] transition-colors"
              >
                <Github className="w-3.5 h-3.5" aria-hidden="true" />
                <span>GitHub</span>
              </a>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-[#FBF3EC]/12 space-y-2">
          <p className="font-mono-tabular text-xs text-[#9A9690]">
            Enrollment · <span className="text-[#FBF3EC]">{member.enrollment}</span>
          </p>
          <a
            href={`mailto:${member.email}`}
            className="inline-flex items-center gap-2 text-xs text-[#FBF3EC] hover:text-[#9A9690] transition-colors max-w-full"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-mono-tabular">{member.email}</span>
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
      className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 scroll-mt-24 text-[#FBF3EC]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#FBF3EC]/14 pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9A9690]">
            — Meet the Developers
          </p>
          <h2 id="developers-heading" className="font-editorial text-3xl sm:text-4xl text-[#FBF3EC]">
            Developers &amp; Academic Mentorship
          </h2>
          <p className="font-grotesque text-sm text-[#9A9690] leading-relaxed">
            {PROJECT_CREDITS.acknowledgment}
          </p>
        </div>
        <p className="font-mono-tabular text-xs text-[#9A9690] shrink-0">
          {PROJECT_CREDITS.institution}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {DEVELOPER_TEAM.map((member, idx) => (
          <DeveloperProfileCard key={member.id} member={member} index={idx} />
        ))}
      </div>

      <motion.article
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="group bg-[#0A0A0A] border border-[#FBF3EC]/18 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center gap-6 sm:gap-8"
      >
        <div className="relative w-32 sm:w-36 aspect-[4/5] overflow-hidden bg-[#121212] border border-[#FBF3EC]/18 shrink-0 flex items-center justify-center">
          {!mentorImgFailed ? (
            <img
              src={FACULTY_MENTOR.photo}
              alt={FACULTY_MENTOR.photoAlt}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setMentorImgFailed(true)}
              className={`w-full h-full object-cover ${FACULTY_MENTOR.photoPosition} grayscale-[22%] group-hover:grayscale-0 transition-all duration-500`}
            />
          ) : (
            <UserRound className="w-8 h-8 text-[#9A9690]" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <div className="inline-flex items-center gap-2 font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#9A9690]">
            <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {FACULTY_MENTOR.role} · {FACULTY_MENTOR.designation}
            </span>
          </div>
          <div>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#FBF3EC]">
              {FACULTY_MENTOR.name}
            </h3>
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#9A9690] mt-1.5">
              <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {FACULTY_MENTOR.department} · {FACULTY_MENTOR.institution}
              </span>
            </p>
          </div>
          <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed max-w-2xl">
            {FACULTY_MENTOR.guidanceNote}
          </p>
        </div>
      </motion.article>
    </section>
  );
}
