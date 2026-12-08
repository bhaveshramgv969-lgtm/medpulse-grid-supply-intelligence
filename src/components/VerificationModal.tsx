import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, X, XCircle } from 'lucide-react';
import {
  runVerificationSuite,
  VerificationCheckResult,
} from '../engine/verificationSuite';
import { useModalAccessibility } from './useModalAccessibility';

export interface VerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAnnounce: (message: string) => void;
}

/**
 * Interactive Verification Suite modal executing real-time automated checks against
 * the supply intelligence engine, idempotent transfers, procurement math, decision briefings, and security validators.
 */
export const VerificationModal: React.FC<VerificationModalProps> = memo(
  ({ isOpen, onClose, onAnnounce }) => {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const [results, setResults] = useState<VerificationCheckResult[]>([]);

    const executeSuite = useCallback(() => {
      const suiteResults = runVerificationSuite();
      setResults(suiteResults);
      const passedCount = suiteResults.filter((r) => r.passed).length;
      onAnnounce(
        `Verification suite completed: ${passedCount} of ${suiteResults.length} automated checks passed.`
      );
    }, [onAnnounce]);

    useEffect(() => {
      if (isOpen) {
        executeSuite();
      }
    }, [isOpen, executeSuite]);

    useModalAccessibility(isOpen, dialogRef, onClose);

    if (!isOpen) {
      return null;
    }

    const passedCount = results.filter((r) => r.passed).length;
    const allPassed = results.length > 0 && passedCount === results.length;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verification-modal-title"
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg"
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2
                id="verification-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                Automated Verification Suite
              </h2>
              <p className="text-xs text-slate-500">
                Live execution of forecasting, FEFO redistribution idempotency, procurement math, decision briefings, security validation, and performance benchmarks.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Verification Suite dialog"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {allPassed ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              ) : (
                <XCircle className="h-5 w-5 text-red-700" aria-hidden="true" />
              )}
              <span className={allPassed ? 'text-emerald-800' : 'text-red-800'}>
                {passedCount} / {results.length} Checks Passed
              </span>
            </div>
            <button
              type="button"
              onClick={executeSuite}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Re-Run Suite</span>
            </button>
          </div>

          <div className="space-y-3">
            {results.map((item) => (
              <div
                key={item.id}
                className="rounded-md border border-slate-200 bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        item.passed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {item.passed ? 'PASS' : 'FAIL'}
                    </span>
                    <h3 className="text-xs font-semibold text-slate-900">
                      {item.title}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {item.durationMs} ms
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.details}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }
);

VerificationModal.displayName = 'VerificationModal';
