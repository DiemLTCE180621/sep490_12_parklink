import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import inspectorService from '../../services/inspectorService';

const RejectInspectionModal = ({ facility, onClose, onRejected }) => {
  const { t } = useTranslation('inspector');
  const dialogRef = useRef(null);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!reason.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError('');
    try {
      await inspectorService.rejectInspection(facility.id, reason.trim());
      onRejected(facility.id);
    } catch (err) {
      setError(err.message || t('reject.error'));
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="inspection-rejection-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-5 shadow-xl backdrop:bg-slate-900/50"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSubmitting) onClose();
      }}
    >
      <h3 id="inspection-rejection-title" className="text-base font-bold text-slate-900">{t('reject.action')}</h3>
      <p className="mt-1 text-sm text-slate-600">{facility.name}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3" aria-busy={isSubmitting}>
        <label htmlFor="inspection-rejection-reason" className="block text-sm font-semibold text-slate-800">
          {t('reject.reason')}
        </label>
        <textarea
          id="inspection-rejection-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          rows={4}
          required
          disabled={isSubmitting}
          className="w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
        />
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {t('reject.cancel')}
          </button>
          <button type="submit" disabled={isSubmitting || !reason.trim()} className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {isSubmitting ? t('reject.submitting') : t('reject.confirm')}
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default RejectInspectionModal;
