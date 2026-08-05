import React, { useState, useEffect } from 'react';
import { X, User, Phone, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { authAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const AuthModal = () => {
  const { isModalOpen, modalMessage, closeAuthModal, login } = useAuth();

  const [step, setStep] = useState('phone'); // 'phone' | 'otp'
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Reset internal state whenever the overlay is (re)opened.
  useEffect(() => {
    if (isModalOpen) {
      setStep('phone');
      setName('');
      setPhone('');
      setOtp('');
      setDevOtp('');
      setIsLoading(false);
    }
  }, [isModalOpen]);

  if (!isModalOpen) return null;

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.trim();
    if (!/^\d{7,15}$/.test(cleanPhone)) {
      toast.error('Enter a valid phone number');
      return;
    }
    try {
      setIsLoading(true);
      const response = await authAPI.sendOtp({ phone: cleanPhone, name: name.trim() || undefined });
      setDevOtp(response.data.dev_otp || '');
      toast.success('OTP sent!');
      setStep('otp');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to send OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(otp.trim())) {
      toast.error('Enter the OTP you received');
      return;
    }
    try {
      setIsLoading(true);
      const response = await authAPI.verifyOtp({
        phone: phone.trim(),
        otp: otp.trim(),
        name: name.trim() || undefined,
      });
      login(response.data);
      toast.success('Signed in successfully!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      setIsLoading(true);
      const response = await authAPI.sendOtp({ phone: phone.trim(), name: name.trim() || undefined });
      setDevOtp(response.data.dev_otp || '');
      toast.success('OTP resent!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to resend OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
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

        {step === 'phone' ? (
          <>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-3 mb-1">Sign in / Sign up</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold mb-6">
              We'll text you a one-time code to verify your number.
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
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">Phone Number</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </span>
                  <input
                    type="tel"
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white text-sm font-medium transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 bg-teal-700 text-white font-bold rounded-xl shadow-lg hover:bg-teal-800 active:scale-[0.99] transition duration-200 mt-2 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 text-sm"
              >
                {isLoading ? 'Sending OTP...' : (<>Send OTP <ArrowRight className="w-4 h-4" /></>)}
              </button>
            </form>
          </>
        ) : (
          <>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-3 mb-1">Enter OTP</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold mb-2">
              Code sent to +{phone}
            </p>
            {devOtp && (
              <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 mb-4">
                Demo mode (no SMS gateway yet): your OTP is <span className="tracking-widest">{devOtp}</span>
              </p>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">One-Time Code</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, ''))}
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white text-sm font-medium tracking-[0.3em] transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 bg-teal-700 text-white font-bold rounded-xl shadow-lg hover:bg-teal-800 active:scale-[0.99] transition duration-200 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 text-sm"
              >
                {isLoading ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <div className="flex justify-between items-center text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Change number
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={isLoading}
                  className="font-bold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 transition-colors disabled:opacity-50"
                >
                  Resend OTP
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
