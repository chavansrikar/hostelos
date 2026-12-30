"use client";

import type { ReactNode } from "react";
import { Clock, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { useApp } from "@/components/providers";
import { Logo } from "@/components/shared/logo";

export const ACE_OFFICIAL_SITE = "https://www.aceec.ac.in/";

/** Gold notification strip carrying the real ACE campus location. */
export function AceNoticeStrip({ className }: { className?: string }) {
  const { t } = useApp();
  return (
    <div
      data-testid="ace-notice-strip"
      className={[
        "relative z-50 border-b border-[#b57a00] bg-[#e09900] text-[#1a1300]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 text-[11px] font-semibold leading-snug sm:px-6 sm:text-xs">
        <p className="flex min-w-0 items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{t("ace.notice")}</span>
        </p>
        <a
          href={ACE_OFFICIAL_SITE}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-md underline decoration-[#1a1300]/60 underline-offset-2 hover:decoration-[#1a1300]"
        >
          {t("ace.officialSite")}
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/** Dark charcoal ACE campus footer shared by public pages. */
export function AceCampusFooter({ children }: { children?: ReactNode }) {
  const { t } = useApp();
  return (
    <footer
      data-testid="ace-campus-footer"
      className="relative border-t-4 border-[#e09900] bg-[#151515] text-white"
    >
      <div className="mx-auto grid w-full max-w-7xl gap-7 px-4 py-9 sm:px-6 lg:grid-cols-[1.1fr_1fr_1fr]">
        <div className="min-w-0">
          <Logo size="md" inverted />
          <p className="mt-3 max-w-sm text-sm font-semibold leading-relaxed text-white">
            {t("ace.footerTitle")}
          </p>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-white/80">{t("ace.footerNote")}</p>
        </div>

        <div className="min-w-0 space-y-2.5 text-sm leading-relaxed text-white/85">
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0 text-[#ffb38f]" aria-hidden="true" />
            <span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffd27a]">
                {t("ace.addressLabel")}
              </span>
              {t("ace.address")}
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Clock className="mt-0.5 size-4 shrink-0 text-[#ffb38f]" aria-hidden="true" />
            <span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffd27a]">
                {t("ace.hoursLabel")}
              </span>
              {t("ace.hours")}
            </span>
          </p>
        </div>

        <div className="min-w-0 space-y-2.5 text-sm leading-relaxed text-white/85">
          <p className="flex items-start gap-2">
            <Mail className="mt-0.5 size-4 shrink-0 text-[#ffb38f]" aria-hidden="true" />
            <span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffd27a]">
                {t("ace.contactLabel")}
              </span>
              {t("ace.contact")}
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Phone className="mt-0.5 size-4 shrink-0 text-[#ffb38f]" aria-hidden="true" />
            <a
              href={ACE_OFFICIAL_SITE}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex items-center gap-1 rounded-md font-semibold text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
            >
              {t("ace.visitOfficial")}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </p>
          {children ? <div className="pt-1.5">{children}</div> : null}
        </div>
      </div>
    </footer>
  );
}
