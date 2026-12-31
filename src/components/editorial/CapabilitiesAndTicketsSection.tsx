import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  CAPABILITY_ROWS,
  EDITORIAL_COPY,
  TICKET_STUBS,
} from '@/src/lib/editorialContent';

function ReceiptBarcode({ seed }: { seed: string }) {
  const bars: Array<{ x: number; w: number }> = [];
  let x = 0;
  for (let i = 0; i < seed.length; i++) {
    const n = Number(seed[i]) || 1;
    const w = n === 3 ? 3.2 : n === 2 ? 2.1 : 1.1;
    bars.push({ x, w });
    x += w + (i % 2 === 0 ? 1.8 : 2.6);
  }
  const viewW = Math.max(80, x);
  return (
    <svg
      viewBox={`0 0 ${viewW} 32`}
      className="w-full h-8 text-[#0A0A0A]"
      fill="currentColor"
      aria-hidden="true"
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={0} width={b.w} height={32} />
      ))}
    </svg>
  );
}

export function CapabilitiesAndTicketsSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReduced = useReducedMotion();

  return (
    <section
      ref={sectionRef}
      id="capabilities"
      aria-label="Capabilities and ticket categories"
      className="relative w-full bg-[#FBF3EC] text-[#0A0A0A] py-24 sm:py-32 px-6 sm:px-10 md:px-14 z-10"
    >
      <div className="max-w-7xl mx-auto space-y-24 sm:space-y-28">
        {/* SECTION 6: CAPABILITIES */}
        <div className="space-y-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-end">
            <div className="md:col-span-7 space-y-3">
              <p className="font-grotesque text-xs text-[#57534E]">
                — {EDITORIAL_COPY.capabilities.kicker}
              </p>
              <h2 className="font-grotesque text-[clamp(2.4rem,4.6vw,4.1rem)] font-medium leading-[1.06] tracking-[-0.03em] text-[#0A0A0A]">
                {EDITORIAL_COPY.capabilities.heading}
              </h2>
            </div>
            <p className="md:col-span-5 font-grotesque text-sm sm:text-[15px] text-[#57534E] leading-relaxed max-w-md md:ml-auto">
              {EDITORIAL_COPY.capabilities.aside}
            </p>
          </div>

          <div className="border-t border-[#0A0A0A]/14 divide-y divide-[#0A0A0A]/14">
            {CAPABILITY_ROWS.map((row, idx) => (
              <motion.div
                key={row.num}
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.65, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="py-7 sm:py-9 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
              >
                <span className="font-mono-tabular text-xs text-[#57534E] md:col-span-1">
                  {row.num}
                </span>
                <h3 className="font-grotesque text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[#0A0A0A] md:col-span-5">
                  {row.title}
                </h3>
                <p className="font-grotesque text-sm sm:text-[15px] text-[#57534E] leading-relaxed md:col-span-6">
                  {row.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* SECTION 7: THERMAL-RECEIPT TICKET STUBS (real CampusCare categories, zero fake prices) */}
        <div className="space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-6 items-stretch pt-2">
            {TICKET_STUBS.map((stub, idx) => (
              <motion.article
                key={stub.id}
                initial={prefersReduced ? false : { opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.65, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="receipt-edge-top receipt-edge-bottom bg-[#FFFFFF] text-[#0A0A0A] px-6 py-7 flex flex-col justify-between gap-6 shadow-[0_12px_36px_-22px_rgba(10,10,10,0.22)]"
              >
                <div className="space-y-4">
                  {/* Ticket Stamp Header */}
                  <div className="text-center border-b border-dashed border-[#0A0A0A]/25 pb-4 space-y-1">
                    <p className="font-mono-tabular text-[10px] tracking-[0.18em] text-[#57534E]">
                      CAMPUSCARE · {stub.code}
                    </p>
                    <h3 className="font-editorial text-lg font-bold tracking-[0.02em] text-[#0A0A0A]">
                      {stub.title}
                    </h3>
                    <p className="font-mono-tabular text-[10px] text-[#57534E]">
                      {stub.scope}
                    </p>
                  </div>

                  {/* Checklist Lines */}
                  <dl className="space-y-2.5 font-mono-tabular text-[11px]">
                    {stub.steps.map((step) => (
                      <div
                        key={step.label}
                        className="flex items-baseline justify-between gap-2 border-b border-dotted border-[#0A0A0A]/15 pb-1.5"
                      >
                        <dt className="text-[#57534E]">{step.label}</dt>
                        <dd className="text-[#0A0A0A] font-medium text-right">{step.detail}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Barcode & Action */}
                <div className="space-y-4 pt-2">
                  <div className="flex items-baseline justify-between font-mono-tabular text-xs font-bold border-t border-dashed border-[#0A0A0A]/25 pt-3">
                    <span>FEE</span>
                    <span>FREE · MITS</span>
                  </div>

                  <Link
                    to={`/report?category=${encodeURIComponent(stub.categoryQuery)}`}
                    className="editorial-focus w-full py-2.5 px-4 bg-[#0A0A0A] text-[#FBF3EC] hover:bg-[#222222] font-mono-tabular text-[11px] font-semibold tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-colors duration-200 whitespace-nowrap"
                  >
                    <span>FILE TICKET</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>

                  <div className="space-y-1.5">
                    <ReceiptBarcode seed={stub.barcodeSeed} />
                    <p className="text-center font-mono-tabular text-[9px] tracking-[0.14em] text-[#57534E]">
                      TRACKED LIVE · VERIFIED CLOSURE
                    </p>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          <p className="font-grotesque text-xs text-[#57534E] max-w-md leading-relaxed">
            {EDITORIAL_COPY.tickets.note}
          </p>
        </div>
      </div>
    </section>
  );
}
