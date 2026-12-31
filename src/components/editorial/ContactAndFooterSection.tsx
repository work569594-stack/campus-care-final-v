import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { EDITORIAL_COPY } from '@/src/lib/editorialContent';

const PORTAL_STRIP = [
  'MAIN BUILDING',
  'LABS & WORKSHOPS',
  'LECTURE HALLS',
  'LIBRARY & STARTUP',
  'GROUNDS & COURTS',
];

export function ContactAndFooterSection() {
  return (
    <div className="relative w-full z-10 overflow-x-clip">
      {/* SECTION 10A: LIGHT CONTACT BLOCK */}
      <section
        id="contact"
        aria-label="Report an issue"
        className="w-full bg-[#FBF3EC] text-[#0A0A0A] pt-24 sm:pt-32 pb-16 sm:pb-20 px-6 sm:px-10 md:px-14"
      >
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="space-y-4">
            <p className="font-grotesque text-xs text-[#57534E]">
              — {EDITORIAL_COPY.contact.kicker}
            </p>
            <h2 className="font-grotesque text-[clamp(3rem,8vw,6.8rem)] font-medium leading-[0.98] tracking-[-0.04em]">
              <span className="text-[#0A0A0A]">{EDITORIAL_COPY.contact.headingStart} </span>
              <span className="text-[#9E978F]">{EDITORIAL_COPY.contact.headingMuted}</span>
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-8">
            <p className="font-grotesque text-sm sm:text-base text-[#57534E] leading-relaxed max-w-md">
              {EDITORIAL_COPY.contact.description}
            </p>

            <Link
              to={EDITORIAL_COPY.contact.primaryTo}
              className="editorial-focus px-7 py-3.5 rounded-full bg-[#0A0A0A] text-[#FBF3EC] hover:bg-[#242424] font-grotesque text-sm font-medium inline-flex items-center gap-2.5 transition-colors duration-200 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>{EDITORIAL_COPY.contact.primaryCta}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Quiet campus strip */}
          <div className="border-t border-[#0A0A0A]/14 pt-6 space-y-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-mono-tabular tracking-[0.06em] text-[#57534E]">
              <span>Covered areas</span>
              {PORTAL_STRIP.map((item) => (
                <span key={item} className="text-[#0A0A0A]/75">
                  {item}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 font-grotesque text-xs text-[#57534E]">
              <Link
                to="/track"
                className="editorial-focus hover:text-[#0A0A0A] border-b border-transparent hover:border-[#0A0A0A] transition-colors"
              >
                Track an existing ticket
              </Link>
              <span>MITS Gwalior</span>
              <span>Race Course Road, Gwalior</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 10B: DARK FOOTER + FULL-WIDTH WORDMARK */}
      <footer className="w-full bg-[#000000] text-[#FBF3EC] pt-16 sm:pt-24 pb-8 px-6 sm:px-10 md:px-14">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 pb-16 sm:pb-24">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-grotesque text-sm text-[#9A9690] leading-relaxed max-w-xs">
              {EDITORIAL_COPY.footer.blurb}
            </p>
          </div>

          {EDITORIAL_COPY.footer.columns.map((col) => (
            <div key={col.heading} className="lg:col-span-2 space-y-3">
              <h3 className="font-grotesque text-xs text-[#9A9690] font-normal">
                {col.heading}
              </h3>
              {'links' in col && col.links ? (
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="editorial-focus inline-flex items-center gap-1 font-grotesque text-sm text-[#FBF3EC] hover:text-[#9A9690] transition-colors"
                      >
                        <span>{link.label}</span>
                        {link.to === '/demo' && (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#9A9690]" aria-hidden="true" />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="space-y-2 font-grotesque text-sm text-[#FBF3EC]">
                  {col.meta?.map((line) => (
                    <li key={line} className={line === 'MITS Gwalior' ? 'text-[#FBF3EC]' : 'text-[#9A9690]'}>
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {/* Full-Width Edge-to-Edge Typewriter Wordmark */}
        <div className="w-full overflow-hidden select-none pt-4 pb-6" aria-hidden="true">
          <svg
            viewBox="0 0 1120 190"
            className="w-full h-auto block text-[#FBF3EC]"
            preserveAspectRatio="xMidYMid meet"
          >
            <text
              x="560"
              y="152"
              textAnchor="middle"
              fill="currentColor"
              style={{
                fontFamily: "'Courier Prime', Georgia, serif",
                fontSize: '182px',
                letterSpacing: '-0.04em',
              }}
            >
              CampusCare
            </text>
          </svg>
        </div>

        {/* Bottom quiet bar */}
        <div className="max-w-7xl mx-auto border-t border-[#FBF3EC]/12 pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 font-grotesque text-[11px] text-[#9A9690]">
          <p>{EDITORIAL_COPY.footer.bottomLeft}</p>
          <p>{EDITORIAL_COPY.footer.bottomRight}</p>
        </div>
      </footer>
    </div>
  );
}
