import React, { memo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';

export interface HeaderProps {
  onOpenVerification: () => void;
}

/**
 * Single-row 3-zone top navigation bar adhering to the clinical workspace contract.
 */
export const Header: React.FC<HeaderProps> = memo(({ onOpenVerification }) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <a
          href="#overview"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {APP_CONFIG.NAME}
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#overview"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Overview
          </a>
          <a
            href="#network"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Network
          </a>
          <a
            href="#inventory"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Inventory
          </a>
          <a
            href="#redistribution"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Redistribution
          </a>
          <a
            href="#procurement"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Procurement
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenVerification}
            aria-label="Open automated verification suite"
            className="inline-flex items-center gap-2 rounded-md bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Run Verification Suite</span>
          </button>
        </div>
      </div>
    </header>
  );
});

Header.displayName = 'Header';
