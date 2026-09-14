import React, { useState, useEffect } from 'react';
import { X, User, Mail, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { authAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const AuthModal = () => {
  const { isModalOpen, modalMessage, closeAuthModal, login } = useAuth();

  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [devOtp, setDevOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  // Reset state whenever modal reopens
  useEffect(() => {
    if (isModalOpen) {
      setStep('email');
      setName('');
      setEmail('');
      setOtp(['', '', '', '', '', '']);
      setDevOtp('');
      setIsLoading(false);
      setResendTimer(0);
    }
  }, [isModalOpen]);

  // Countdown timer for resend
  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  if (!isModalOpen) return null;

  const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!isValidEmail(email.trim())) {
      toast.error('Please enter a valid email address.');
      return;
    }
    try {
      setIsLoading(true);
      const response = await authAPI.sendOtp({ email: email.trim(), name: name.trim() || undefined });
      setDevOtp(response.data.dev_otp || '');
      toast.success('OTP sent to your email!');
      setStep('otp');
      setResendTimer(60);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to send OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle individual OTP digit inputs
  const handleOtpChange = (idx, value) => {
    if (!/^\d?$/.test(value)) return;
    const next = [...otp];
    next[idx] = value;
    setOtp(next);
    if (value && idx < 5) {
      document.getElementById(`otp-input-${idx + 1}`)?.focus();
    }
  };

  const handleOtpKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
      document.getElementById(`otp-input-${idx - 1}`)?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const paste = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (paste.length > 0) {
      const next = [...otp];
      paste.split('').forEach((ch, i) => { if (i < 6) next[i] = ch; });
      setOtp(next);
      document.getElementById(`otp-input-${Math.min(paste.length, 5)}`)?.focus();
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const otpString = otp.join('');
    if (otpString.length < 6) {
      toast.error('Please enter the full 6-digit OTP.');
      return;
    }
    try {
      setIsLoading(true);
      const response = await authAPI.verifyOtp({
        email: email.trim(),
        otp: otpString,
        name: name.trim() || undefined,
      });
      const { access_token, customerId, name: userName, email: userEmail, requires_2fa } = response.data;
      if (!requires_2fa && access_token) {
        login({ access_token, customerId, name: userName, email: userEmail });
        toast.success('Signed in successfully!');
      } else {
        toast('2FA verification required — coming soon!');
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    try {
      setIsLoading(true);
      const response = await authAPI.sendOtp({ email: email.trim(), name: name.trim() || undefined });
      setDevOtp(response.data.dev_otp || '');
      setOtp(['', '', '', '', '', '']);
      toast.success('OTP resent!');
      setResendTimer(60);
      document.getElementById('otp-input-0')?.focus();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to resend OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeAuthModal(); }}
    >
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-white/50 dark:border-slate-800 p-8 animate-in zoom-in-95 slide-in-from-bottom-4 duration-200">
        <button
          onClick={closeAuthModal}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 p-2 rounded-full transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <img src="/Designer (1).png" alt="Logo" className="w-8 h-8 object-contain" />
          <span className="font-extrabold text-xl uppercase tracking-tight text-slate-800 dark:text-white">Revu</span>
        </div>

        {modalMessage && (
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 mt-2 mb-1">{modalMessage}</p>
        )}

        {/* ── Step 1: Email entry ── */}
        {step === 'email' ? (
          <>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-3 mb-1">Sign in / Sign up</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold mb-6">
              We'll send a one-time code to your email address.
            </p>

            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  Name <span className="normal-case font-medium text-slate-400">(new accounts only)</span>
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white text-sm font-medium transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">Email Address</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white text-sm font-medium transition-all"
                    autoComplete="email"
                  />
                </div>
              </div>

              <button
                type="submit"
                id="send-otp-btn"
                disabled={isLoading}
                className="w-full py-3.5 px-4 bg-teal-700 text-white font-bold rounded-xl shadow-lg hover:bg-teal-800 active:scale-[0.99] transition duration-200 mt-2 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 text-sm"
              >
                {isLoading ? 'Sending…' : (<>Send OTP <ArrowRight className="w-4 h-4" /></>)}
              </button>
            </form>
          </>
        ) : (
          /* ── Step 2: OTP verification ── */
          <>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-3 mb-1">Check your email</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold mb-4">
              Code sent to <span className="text-teal-700 dark:text-teal-400 font-bold">{email}</span>
            </p>

            {devOtp && (
              <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 mb-4">
                Demo mode — no SMTP configured. Your OTP is: <span className="tracking-widest font-mono text-sm">{devOtp}</span>
              </p>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-5">
              {/* 6-box OTP input */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                  One-Time Code
                </label>
                <div className="flex gap-2 justify-between" onPaste={handleOtpPaste}>
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-input-${idx}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="w-12 h-14 text-center text-xl font-black bg-white dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white transition-all"
                      autoFocus={idx === 0}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                id="verify-otp-btn"
                disabled={isLoading || otp.join('').length < 6}
                className="w-full py-3.5 px-4 bg-teal-700 text-white font-bold rounded-xl shadow-lg hover:bg-teal-800 active:scale-[0.99] transition duration-200 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 text-sm"
              >
                {isLoading ? 'Verifying…' : 'Verify & Continue'}
              </button>

              <div className="flex justify-between items-center text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep('email')}
                  className="font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Change email
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={isLoading || resendTimer > 0}
                  className="font-bold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 transition-colors disabled:opacity-50"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default AuthModal;
