import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Mail, Loader2, X, RefreshCw, AlertCircle } from 'lucide-react';

const ContractOtpModal = ({
  isOpen,
  onClose,
  onConfirm,
  onResend,
  emailHint = '',
  title,
  description,
  confirmLabel,
  submitting = false,
  resending = false,
  error = '',
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');

  const resolvedTitle = title || (isEn ? 'Email OTP Verification' : 'Xác thực OTP qua Email');
  const resolvedDescription =
    description ||
    (isEn
      ? 'Please enter the 6-digit OTP code sent to your email to confirm.'
      : 'Vui lòng nhập mã OTP gồm 6 chữ số đã được gửi tới email của bạn để xác nhận.');
  const resolvedConfirmLabel = confirmLabel || (isEn ? 'Verify OTP' : 'Xác nhận OTP');

  const [otpCode, setOtpCode] = useState('');
  const [countdown, setCountdown] = useState(60);

  useEffect(() => {
    if (isOpen) {
      setOtpCode('');
      setCountdown(60);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [isOpen, countdown]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (otpCode.trim().length !== 6 || submitting) return;
    onConfirm(otpCode.trim());
  };

  const handleResendClick = async () => {
    if (countdown > 0 || resending || !onResend) return;
    await onResend();
    setCountdown(60);
    setOtpCode('');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-teal-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-200" />
            <h3 className="text-base font-bold">{resolvedTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1 rounded-lg hover:bg-white/15 transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200/70 flex items-start gap-2.5 text-xs text-slate-700">
            <Mail className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="leading-relaxed">{resolvedDescription}</p>
              {emailHint && (
                <p className="font-semibold text-teal-900">
                  {isEn ? 'Recipient email:' : 'Email nhận mã:'} <span className="font-mono">{emailHint}</span>
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {isEn ? 'OTP Code (6 digits)' : 'Mã OTP (6 chữ số)'} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isEn ? 'OTP is valid for 5 minutes' : 'Mã OTP có hiệu lực trong 5 phút'}</span>
            <button
              type="button"
              onClick={handleResendClick}
              disabled={countdown > 0 || resending}
              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-800 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              {countdown > 0
                ? (isEn ? `Resend (${countdown}s)` : `Gửi lại (${countdown}s)`)
                : (isEn ? 'Resend code' : 'Gửi lại mã')}
            </button>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {isEn ? 'Cancel' : 'Hủy'}
            </button>
            <button
              type="submit"
              disabled={otpCode.length !== 6 || submitting}
              className="px-5 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {resolvedConfirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default ContractOtpModal;
