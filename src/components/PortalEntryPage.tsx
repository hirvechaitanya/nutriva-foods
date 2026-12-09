import React from 'react';
import { ArrowRight, Building2, Layers, Sparkles, UserCheck } from 'lucide-react';
import type { BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/api';

const DEFAULT_OFFICIAL_LOGO = '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png';

interface PortalEntryPageProps {
  data: BootstrapPayload;
  onSelectPortal: (portal: 'owner' | 'employee') => void;
}

export function PortalEntryPage({ data, onSelectPortal }: PortalEntryPageProps) {
  const logoSrc = data.settings.officialLogoUrl || DEFAULT_OFFICIAL_LOGO;
  const unreadAlerts = data.notifications.filter((n) => n.status === 'unread').length;
  const totalStockCost = data.computed.totalInventoryValueAtCost;

  return (
    <div className="min-h-screen relative overflow-hidden bg-nutriva-aurora text-slate-900 flex flex-col">
      {/* Subtle architectural botanical line-art & refracted light ribbons */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <svg
          className="absolute -right-24 -top-20 w-[620px] h-[620px] text-emerald-900/[0.06]"
          viewBox="0 0 600 600"
          fill="none"
        >
          <circle cx="300" cy="300" r="260" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="300" cy="300" r="195" stroke="currentColor" strokeWidth="1" strokeDasharray="6 8" />
          <path d="M120 420 C 210 310, 340 240, 490 120" stroke="currentColor" strokeWidth="1.4" />
          <path d="M240 480 C 310 350, 390 270, 520 190" stroke="currentColor" strokeWidth="1" />
        </svg>
        <svg
          className="absolute -left-28 -bottom-24 w-[520px] h-[520px] text-amber-800/[0.07]"
          viewBox="0 0 500 500"
          fill="none"
        >
          <circle cx="250" cy="250" r="220" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="250" cy="250" r="150" stroke="currentColor" strokeWidth="1" strokeDasharray="4 7" />
        </svg>
      </div>

      {/* Translucent Frosted Glass Top Bar */}
      <header className="relative z-10 h-16 px-4 sm:px-8 flex items-center justify-between bg-white/55 backdrop-blur-xl border-b border-white/80 shadow-[0_4px_20px_rgba(11,48,30,0.04)]">
        <div className="flex items-center">
          <img
            src={logoSrc}
            alt="NUTRIVA Foods"
            className="h-10 w-auto object-contain mix-blend-multiply"
          />
        </div>
        <div className="text-xs font-medium text-slate-700 text-right">
          <div>{data.settings.location}</div>
          <div className="text-[11px] text-slate-500 font-mono">
            GST {data.settings.gstin} · FSSAI {data.settings.fssaiLicense}
          </div>
        </div>
      </header>

      {/* Main Creative Split Showcase */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Deep Forest Emerald & Harvest Gold Glass Showcase */}
          <section
            aria-label="NUTRIVA Foods Operations Identity"
            className="lg:col-span-5 rounded-2xl glass-brand-hero text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden"
          >
            {/* Subtle luminous glass ring inside hero panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -right-20 w-72 h-72 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 -right-10 w-52 h-52 rounded-full border border-amber-300/15"
            />

            <div className="relative z-10 space-y-6">
              {/* Official Logo Luminous Porcelain Crest */}
              <div className="inline-flex items-center rounded-xl bg-[#f8f8f6]/95 px-5 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.22)] border border-white/80">
                <img
                  src={logoSrc}
                  alt="NUTRIVA Foods official logo"
                  className="h-14 sm:h-16 w-auto object-contain"
                />
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold tracking-wider text-amber-200/90">
                  Packaged Food Manufacturing Suite
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.12]">
                  {data.settings.tagline}
                </h1>
                <p className="text-sm text-emerald-100/80 leading-relaxed max-w-md">
                  Unified command across snack production lines, FEFO batch traceability, financial intelligence, and plant workforce operations.
                </p>
              </div>
            </div>

            {/* Frosted Dark-Glass Live Operations Snapshot */}
            <div className="relative z-10 mt-8 pt-6 border-t border-white/12 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-white/[0.08] backdrop-blur-md border border-white/14 p-3 flex sm:block items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-emerald-200/75">Snack Lines</div>
                    <div className="text-[10px] text-emerald-100/60 sm:hidden">Products · SKUs</div>
                  </div>
                  <div className="text-right sm:text-left">
                    <div className="font-mono text-base font-bold text-white tabular-nums sm:mt-1">
                      {data.finishedProducts.length} / {data.skus.length}
                    </div>
                    <div className="text-[10px] text-emerald-100/60 mt-0.5 hidden sm:block">Products · SKUs</div>
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.08] backdrop-blur-md border border-white/14 p-3 flex sm:block items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-emerald-200/75">Stock Value</div>
                    <div className="text-[10px] text-emerald-100/60 sm:hidden">At Cost Basis</div>
                  </div>
                  <div className="text-right sm:text-left">
                    <div className="font-mono text-sm sm:text-[15px] font-bold text-amber-200 tabular-nums sm:mt-1 whitespace-nowrap">
                      {formatInr(totalStockCost)}
                    </div>
                    <div className="text-[10px] text-emerald-100/60 mt-0.5 hidden sm:block">At Cost Basis</div>
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.08] backdrop-blur-md border border-white/14 p-3 flex sm:block items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-emerald-200/75">Plant Team</div>
                    <div className="text-[10px] text-emerald-100/60 sm:hidden">7 Departments</div>
                  </div>
                  <div className="text-right sm:text-left">
                    <div className="font-mono text-base font-bold text-white tabular-nums sm:mt-1">
                      {data.employees.length} Staff
                    </div>
                    <div className="text-[10px] text-emerald-100/60 mt-0.5 hidden sm:block">7 Departments</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-emerald-100/70">
                <span>{data.settings.location}</span>
                <span className="font-mono text-amber-200/80">As of {data.todayIso}</span>
              </div>
            </div>
          </section>

          {/* Right Column: Frosted Glass Portal Entry Selector */}
          <section
            aria-label="Workspace Portal Selection"
            className="lg:col-span-7 rounded-2xl glass-stage p-6 sm:p-9 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3 pb-6 border-b border-emerald-950/8">
                <div>
                  <div className="text-xs font-semibold text-emerald-800">
                    Workspace Access
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gradient-brand mt-1">
                    Select Your Portal
                  </h2>
                </div>
                <div className="text-xs font-mono text-slate-500">
                  2 Dedicated Portals
                </div>
              </div>

              {/* Two Clickable Frosted-Glass Portal Cards */}
              <div className="space-y-4 mt-6">
                {/* 1. Owner Portal */}
                <button
                  type="button"
                  onClick={() => onSelectPortal('owner')}
                  className="group w-full text-left rounded-xl p-5 sm:p-6 bg-gradient-to-br from-white/90 via-white/78 to-emerald-50/60 backdrop-blur-lg border border-white/95 ring-1 ring-emerald-900/10 shadow-[0_10px_30px_rgba(14,59,37,0.06)] hover:from-white hover:to-emerald-50/90 hover:ring-emerald-700/45 hover:shadow-[0_16px_42px_rgba(14,59,37,0.14)] hover:-translate-y-0.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#0b3a24] via-[#146338] to-[#0f766e] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(16,99,56,0.28)] shrink-0 group-hover:scale-[1.03] transition-transform">
                        <Building2 className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                            Owner Portal
                          </h3>
                          <span className="text-xs font-mono text-emerald-800 font-medium">
                            · 20 Modules
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Executive Dashboard, Analytics, AI Intelligence, FEFO Inventory, Manufacturing & BOM, Quality Control, Finance, Procurement, and HR.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-emerald-950/8 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">{data.rawMaterials.length}</span> Raw Items
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                        <span className="font-mono font-semibold text-amber-700 tabular-nums">{unreadAlerts}</span> Alerts Active
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 group-hover:text-emerald-900">
                      Enter Owner Portal
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                  </div>
                </button>

                {/* 2. Employee Portal */}
                <button
                  type="button"
                  onClick={() => onSelectPortal('employee')}
                  className="group w-full text-left rounded-xl p-5 sm:p-6 bg-gradient-to-br from-white/90 via-white/78 to-amber-50/55 backdrop-blur-lg border border-white/95 ring-1 ring-amber-900/10 shadow-[0_10px_30px_rgba(120,86,20,0.05)] hover:from-white hover:to-amber-50/85 hover:ring-amber-700/40 hover:shadow-[0_16px_42px_rgba(120,86,20,0.12)] hover:-translate-y-0.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#656f18] via-[#8b9425] to-[#b48324] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(139,148,37,0.30)] shrink-0 group-hover:scale-[1.03] transition-transform">
                        <UserCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                            Employee Portal
                          </h3>
                          <span className="text-xs font-mono text-amber-800 font-medium">
                            · 10 Modules
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Shift Check-In/Check-Out, Attendance History, Assigned Tasks & Deadlines, Leave Applications, Demo Payslips, and Plant Announcements.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-amber-950/8 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">{data.employees.length}</span> Staff Profiles
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">{data.tasks.length}</span> Assigned Tasks
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6b7419] group-hover:text-slate-900">
                      Enter Employee Portal
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Quiet Footer Line */}
            <div className="mt-6 pt-4 border-t border-emerald-950/8 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Demo & Live database records clearly distinguished</span>
              <span className="font-mono text-slate-400">7 Departments · 4 Snack Categories</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
