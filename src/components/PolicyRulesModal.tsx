import React, { memo, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_POLICY_RULES, POLICY_RULE_BOUNDS } from '../config/constants';
import { PolicyRulesConfig } from '../engine/types';
import { validatePolicyRules } from '../security/validators';
import { useModalAccessibility } from './useModalAccessibility';

export interface PolicyRulesModalProps {
  isOpen: boolean;
  currentPolicy: PolicyRulesConfig;
  onClose: () => void;
  onSavePolicy: (nextPolicy: PolicyRulesConfig) => void;
}

/**
 * Safe numeric/boolean policy rules editor with strict schema bounds and zero eval usage.
 */
export const PolicyRulesModal: React.FC<PolicyRulesModalProps> = memo(
  ({ isOpen, currentPolicy, onClose, onSavePolicy }) => {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const [draft, setDraft] = useState<PolicyRulesConfig>(currentPolicy);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
      if (isOpen) {
        setDraft(currentPolicy);
        setErrorMessage(null);
      }
    }, [isOpen, currentPolicy]);

    useModalAccessibility(isOpen, dialogRef, onClose);

    if (!isOpen) {
      return null;
    }

    const handleSubmit = (event: React.FormEvent) => {
      event.preventDefault();
      const result = validatePolicyRules(draft);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setErrorMessage(null);
      onSavePolicy(result.value);
      onClose();
    };

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-rules-title"
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 id="policy-rules-title" className="text-base font-semibold text-slate-900">
                Supply Policy &amp; Threshold Rules
              </h2>
              <p className="text-xs text-slate-500">
                Bounded deterministic parameters governing stockout alerts, donor reserves, and FEFO routing.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Policy Rules dialog"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {errorMessage}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rule-critical"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Critical Alert (days)
                </label>
                <input
                  id="rule-critical"
                  type="number"
                  min={POLICY_RULE_BOUNDS.criticalDaysThreshold.min}
                  max={POLICY_RULE_BOUNDS.criticalDaysThreshold.max}
                  value={draft.criticalDaysThreshold}
                  onChange={(e) =>
                    setDraft({ ...draft, criticalDaysThreshold: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-warning"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Warning Alert (days)
                </label>
                <input
                  id="rule-warning"
                  type="number"
                  min={POLICY_RULE_BOUNDS.warningDaysThreshold.min}
                  max={POLICY_RULE_BOUNDS.warningDaysThreshold.max}
                  value={draft.warningDaysThreshold}
                  onChange={(e) =>
                    setDraft({ ...draft, warningDaysThreshold: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-target"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Target Cover Window (days)
                </label>
                <input
                  id="rule-target"
                  type="number"
                  min={POLICY_RULE_BOUNDS.targetCoverDays.min}
                  max={POLICY_RULE_BOUNDS.targetCoverDays.max}
                  value={draft.targetCoverDays}
                  onChange={(e) =>
                    setDraft({ ...draft, targetCoverDays: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-donor"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Donor Safety Reserve (days)
                </label>
                <input
                  id="rule-donor"
                  type="number"
                  min={POLICY_RULE_BOUNDS.donorSafetyDays.min}
                  max={POLICY_RULE_BOUNDS.donorSafetyDays.max}
                  value={draft.donorSafetyDays}
                  onChange={(e) =>
                    setDraft({ ...draft, donorSafetyDays: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-safety"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Procurement Safety Stock (days)
                </label>
                <input
                  id="rule-safety"
                  type="number"
                  min={POLICY_RULE_BOUNDS.safetyStockDays.min}
                  max={POLICY_RULE_BOUNDS.safetyStockDays.max}
                  value={draft.safetyStockDays}
                  onChange={(e) =>
                    setDraft({ ...draft, safetyStockDays: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-expiry"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Expiry Warning Window (days)
                </label>
                <input
                  id="rule-expiry"
                  type="number"
                  min={POLICY_RULE_BOUNDS.expiryWarningDays.min}
                  max={POLICY_RULE_BOUNDS.expiryWarningDays.max}
                  value={draft.expiryWarningDays}
                  onChange={(e) =>
                    setDraft({ ...draft, expiryWarningDays: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enableFefoPriority}
                  onChange={(e) =>
                    setDraft({ ...draft, enableFefoPriority: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-sky-800"
                />
                <span>Enforce First-Expired-First-Out (FEFO) donor lot prioritization</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enforceColdChainMatch}
                  onChange={(e) =>
                    setDraft({ ...draft, enforceColdChainMatch: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-sky-800"
                />
                <span>Require cold-chain transit qualification for refrigerated medicines</span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setDraft({ ...DEFAULT_POLICY_RULES })}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                Restore Defaults
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 cursor-pointer"
                >
                  Apply Policy
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }
);

PolicyRulesModal.displayName = 'PolicyRulesModal';
