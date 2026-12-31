import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Github, Linkedin, UserRound } from 'lucide-react';
import { EDITORIAL_COPY } from '@/src/lib/editorialContent';
import type { DeveloperMember } from '@/src/lib/credits';

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function TeamPortrait({ member }: { member: DeveloperMember }) {
  const [failed, setFailed] = useState(false);
  const initials = member.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="w-24 h-28 sm:w-28 sm:h-32 overflow-hidden bg-[#121212] border border-[#FBF3EC]/18 shrink-0 flex items-center justify-center">
      {!failed ? (
        <img
          src={member.photo}
          alt={member.photoAlt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${member.photoPosition} grayscale-[22%] hover:grayscale-0 transition-all duration-500`}
        />
      ) : (
        <span className="font-editorial text-2xl text-[#FBF3EC]">{initials}</span>
      )}
    </div>
  );
}

export function PromiseAndTeamSection() {
  const promiseRef = useRef<HTMLDivElement | null>(null);
  const arrowPathRef = useRef<SVGPathElement | null>(null);
  const arrowHeadRef = useRef<SVGPathElement | null>(null);
  const [mentorImgFailed, setMentorImgFailed] = useState(false);
  const prefersReduced = useReducedMotion();

  useIsomorphicLayoutEffect(() => {
    const promiseEl = promiseRef.current;
    const arrowPath = arrowPathRef.current;
    const arrowHead = arrowHeadRef.current;
    if (!promiseEl || !arrowPath || !arrowHead) return;

    const length = arrowPath.getTotalLength();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      arrowPath.style.strokeDasharray = 'none';
      arrowPath.style.strokeDashoffset = '0';
      arrowHead.style.opacity = '1';
      return;
    }

    arrowPath.style.strokeDasharray = `${length}`;
    arrowPath.style.strokeDashoffset = `${length}`;
    arrowHead.style.opacity = '0';

    const ctx = gsap.context(() => {
      gsap
        .timeline({
          scrollTrigger: {
            trigger: promiseEl,
            start: 'top 72%',
            end: 'bottom 58%',
            scrub: 0.4,
          },
        })
        .to(arrowPath, { strokeDashoffset: 0, ease: 'none', duration: 0.85 })
        .to(arrowHead, { opacity: 1, duration: 0.15, ease: 'none' }, 0.82);
    }, promiseRef);

    return () => ctx.revert();
  }, []);

  const [devLeft, devRight] = EDITORIAL_COPY.team.developers;
  const mentor = EDITORIAL_COPY.team.mentor;

  const renderSocialLinks = (member: DeveloperMember, alignRight = false) => (
    <div
      className={`flex flex-wrap items-center gap-3 pt-1 ${alignRight ? 'md:justify-end' : ''}`}
    >
      <a
        href={member.linkedin}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${member.name} on LinkedIn`}
        className="editorial-focus inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] hover:bg-[#FBF3EC] hover:text-[#0A0A0A] font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] transition-colors"
      >
        <Linkedin className="w-3.5 h-3.5" aria-hidden="true" />
        <span>LinkedIn</span>
      </a>
      {member.github && (
        <a
          href={member.github}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${member.name} on GitHub`}
          className="editorial-focus inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#FBF3EC]/20 hover:border-[#FBF3EC] hover:bg-[#FBF3EC] hover:text-[#0A0A0A] font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-[#FBF3EC] transition-colors"
        >
          <Github className="w-3.5 h-3.5" aria-hidden="true" />
          <span>GitHub</span>
        </a>
      )}
    </div>
  );

  return (
    <div className="relative w-full bg-[#000000] text-[#FBF3EC] z-10 overflow-x-clip">
      {/* SECTION 8: PROMISE WITH HAND-DRAWN SELF-DRAWING ARROW */}
      <section
        ref={promiseRef}
        aria-label="Accountability promise"
        className="max-w-7xl mx-auto px-6 sm:px-10 md:px-14 pt-32 pb-28 sm:pt-40 sm:pb-36"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            className="md:col-span-6 space-y-5"
          >
            <p className="font-grotesque text-xs text-[#9A9690]">
              — {EDITORIAL_COPY.promise.kicker}
            </p>
            <h2 className="font-editorial text-[clamp(2rem,3.6vw,3.4rem)] font-normal leading-[1.15] tracking-[-0.025em] text-[#FBF3EC]">
              <span className="block">{EDITORIAL_COPY.promise.line1}</span>
              <span className="block">{EDITORIAL_COPY.promise.line2}</span>
            </h2>
          </motion.div>

          <div className="md:col-span-6 flex items-center justify-start md:justify-center">
            <svg
              viewBox="0 0 360 170"
              fill="none"
              className="w-full max-w-[360px] h-auto text-[#FBF3EC]"
              aria-hidden="true"
            >
              <path
                ref={arrowPathRef}
                d="M 14 142 C 95 148, 175 112, 238 66 C 276 38, 304 34, 336 44"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                ref={arrowHeadRef}
                d="M 322 29 L 338 45 L 319 56"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </div>
        </div>
      </section>

      {/* SECTION 9: MEET THE DEVELOPERS — TWO-COLUMN VERTICAL HAIRLINE SPLIT */}
      <section
        id="developers"
        aria-labelledby="editorial-team-heading"
        className="max-w-7xl mx-auto px-6 sm:px-10 md:px-14 pb-28 sm:pb-36 scroll-mt-24 space-y-14"
      >
        <div className="space-y-4">
          <p className="font-grotesque text-xs text-[#9A9690]">
            — Meet the Developers
          </p>
          <h2
            id="editorial-team-heading"
            className="font-editorial text-[clamp(2.2rem,4.6vw,4.35rem)] font-normal leading-[1.08] tracking-[-0.03em]"
          >
            <span className="text-[#FBF3EC]">{EDITORIAL_COPY.team.headingStart} </span>
            <span className="text-[#7E7A74]">{EDITORIAL_COPY.team.headingMuted}</span>
          </h2>
        </div>

        {/* Two-column vertical split */}
        <div className="relative border-t border-[#FBF3EC]/14 grid grid-cols-1 md:grid-cols-2">
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#FBF3EC]/14"
          />

          {/* Left Developer: Harsh Bairagi */}
          {devLeft && (
            <motion.article
              initial={prefersReduced ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="py-10 md:pr-12 border-b md:border-b-0 border-[#FBF3EC]/14 flex flex-col justify-between gap-7"
            >
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <TeamPortrait member={devLeft} />
                <div className="space-y-2.5 min-w-0">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#9A9690]">
                    {devLeft.role}
                  </p>
                  <h3 className="font-editorial text-[clamp(1.9rem,3vw,2.75rem)] font-normal leading-[1.06] tracking-[-0.025em] text-[#FBF3EC]">
                    {devLeft.name}
                  </h3>
                  <p className="font-grotesque text-xs text-[#9A9690]">{devLeft.department}</p>
                  <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed pt-1">
                    {devLeft.focus}
                  </p>
                  {renderSocialLinks(devLeft, false)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#FBF3EC]/10 font-mono-tabular text-[11px] text-[#9A9690]">
                <span>{devLeft.enrollment}</span>
                <a
                  href={`mailto:${devLeft.email}`}
                  className="editorial-focus inline-flex items-center gap-1 text-[#FBF3EC] hover:text-[#9A9690] transition-colors"
                >
                  <span>{devLeft.email}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </motion.article>
          )}

          {/* Right Developer: Adish Jain (LinkedIn only, no GitHub) */}
          {devRight && (
            <motion.article
              initial={prefersReduced ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="py-10 md:pl-12 flex flex-col justify-between gap-7 md:text-right"
            >
              <div className="flex flex-col sm:flex-row md:flex-row-reverse gap-5 items-start">
                <TeamPortrait member={devRight} />
                <div className="space-y-2.5 min-w-0 flex-1">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#9A9690]">
                    {devRight.role}
                  </p>
                  <h3 className="font-editorial text-[clamp(1.9rem,3vw,2.75rem)] font-normal leading-[1.06] tracking-[-0.025em] text-[#FBF3EC]">
                    {devRight.name}
                  </h3>
                  <p className="font-grotesque text-xs text-[#9A9690]">{devRight.department}</p>
                  <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed pt-1">
                    {devRight.focus}
                  </p>
                  {renderSocialLinks(devRight, true)}
                </div>
              </div>
              <div className="flex flex-wrap items-center md:flex-row-reverse justify-between gap-3 pt-4 border-t border-[#FBF3EC]/10 font-mono-tabular text-[11px] text-[#9A9690]">
                <span>{devRight.enrollment}</span>
                <a
                  href={`mailto:${devRight.email}`}
                  className="editorial-focus inline-flex items-center gap-1 text-[#FBF3EC] hover:text-[#9A9690] transition-colors"
                >
                  <span>{devRight.email}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </motion.article>
          )}
        </div>

        {/* Academic Mentor Row */}
        <motion.article
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="border-t border-[#FBF3EC]/14 pt-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-8"
        >
          <div className="w-20 h-24 sm:w-24 sm:h-28 overflow-hidden bg-[#121212] border border-[#FBF3EC]/15 shrink-0 flex items-center justify-center">
            {!mentorImgFailed ? (
              <img
                src={mentor.photo}
                alt={mentor.photoAlt}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setMentorImgFailed(true)}
                className={`w-full h-full object-cover ${mentor.photoPosition} grayscale-[25%] hover:grayscale-0 transition-all duration-500`}
              />
            ) : (
              <UserRound className="w-7 h-7 text-[#9A9690]" aria-hidden="true" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <p className="font-grotesque text-xs text-[#9A9690]">
              — {mentor.role} · {mentor.designation}
            </p>
            <h3 className="font-editorial text-2xl sm:text-3xl font-normal text-[#FBF3EC] tracking-[-0.02em]">
              {mentor.name}
            </h3>
            <p className="font-grotesque text-xs text-[#9A9690]">
              {mentor.department} · {mentor.institution}
            </p>
            <p className="font-grotesque text-sm text-[#C7C2BC] leading-relaxed max-w-2xl pt-1">
              {mentor.guidanceNote}
            </p>
          </div>
        </motion.article>
      </section>
    </div>
  );
}
