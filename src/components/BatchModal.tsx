import React, { memo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { INPUT_BOUNDS } from '../config/constants';
import { Facility, Medicine } from '../engine/types';
import { ValidatedBatchInput, validateBatchInput } from '../security/validators';
import { useModalAccessibility } from './useModalAccessibility';

export interface BatchModalProps {
  isOpen: boolean;
  facilities: readonly Facility[];
  medicines: readonly Medicine[];
  onClose: () => void;
  onSubmitBatch: (batch: ValidatedBatchInput) => void;
}

/**
 * Accessible modal dialog for adding validated inventory batches.
 */
export const BatchModal: React.FC<BatchModalProps> = memo(
  ({ isOpen, facilities, medicines, onClose, onSubmitBatch }) => {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? 'FAC-A');
    const [medicineId, setMedicineId] = useState(medicines[0]?.id ?? 'MED-X');
    const [batchCode, setBatchCode] = useState('MX-NEW-401');
    const [quantity, setQuantity] = useState('25');
    const [expiryDays, setExpiryDays] = useState('45');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useModalAccessibility(isOpen, dialogRef, onClose);

    if (!isOpen) {
      return null;
    }

    const handleSubmit = (event: React.FormEvent) => {
      event.preventDefault();
      const facilityIds = new Set(facilities.map((f) => f.id));
      const medicineIds = new Set(medicines.map((m) => m.id));

      const result = validateBatchInput(
        {
          facilityId,
          medicineId,
          batchCode,
          quantity,
          expiryDays,
        },
        facilityIds,
        medicineIds
      );

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setErrorMessage(null);
      onSubmitBatch(result.value);
      onClose();
    };

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-batch-title"
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 id="add-batch-title" className="text-base font-semibold text-slate-900">
              Add Inventory Batch
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Add Batch dialog"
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

            <div>
              <label
                htmlFor="batch-facility"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Facility
              </label>
              <select
                id="batch-facility"
                value={facilityId}
                onChange={(e) => setFacilityId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="batch-medicine"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Medicine
              </label>
              <select
                id="batch-medicine"
                value={medicineId}
                onChange={(e) => setMedicineId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {medicines.map((medicine) => (
                  <option key={medicine.id} value={medicine.id}>
                    {medicine.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="batch-code"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Batch Lot Code
              </label>
              <input
                id="batch-code"
                type="text"
                maxLength={INPUT_BOUNDS.MAX_BATCH_CODE_LENGTH}
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="batch-qty"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Quantity (units)
                </label>
                <input
                  id="batch-qty"
                  type="number"
                  min={INPUT_BOUNDS.MIN_TRANSFER_QUANTITY}
                  max={INPUT_BOUNDS.MAX_QUANTITY}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="batch-expiry"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Expiry Window (days)
                </label>
                <input
                  id="batch-expiry"
                  type="number"
                  min={INPUT_BOUNDS.MIN_EXPIRY_DAYS}
                  max={INPUT_BOUNDS.MAX_EXPIRY_DAYS}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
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
                Save Batch
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }
);

BatchModal.displayName = 'BatchModal';
