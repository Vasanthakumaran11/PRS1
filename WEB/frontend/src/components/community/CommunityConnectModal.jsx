import React, { useState, useEffect } from 'react';
import {
  X, Users, Mail, User, ShieldCheck, ArrowRight, ArrowLeft,
  CheckCircle, Trash2, UserPlus, RefreshCw, ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { communityAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

/* ─── Avatar ─────────────────────────────────────────────────────────────── */
function Avatar({ name }) {
  return (
    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-teal-800 text-white font-black text-sm flex items-center justify-center flex-shrink-0 shadow-sm select-none">
      {name?.charAt(0)?.toUpperCase() || '?'}
    </div>
  );
}

/* ─── Step Breadcrumb ─────────────────────────────────────────────────────── */
const STEPS = { list: 0, 'invite-form': 1, 'invite-otp': 2 };
function StepDots({ step }) {
  const current = STEPS[step] ?? 0;
  return (
    <div className="flex items-center gap-1.5 mt-1">
      {[0, 1, 2].map(i => (
        <span
          key={i}
          className={`block h-1.5 rounded-full transition-all duration-300 ${
            i === current
              ? 'w-5 bg-teal-600'
              : i < current
              ? 'w-1.5 bg-teal-300 dark:bg-teal-700'
              : 'w-1.5 bg-slate-200 dark:bg-slate-700'
          }`}
        />
      ))}
    </div>
  );
}

/* ─── Field wrapper ──────────────────────────────────────────────────────── */
function InputField({ label, icon: Icon, children }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
        {label}
      </label>
      <div className="relative flex items-center">
        {Icon && (
          <Icon className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none flex-shrink-0" />
        )}
        {children}
      </div>
    </div>
  );
}

const inputCls =
  'w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all';

/* ─── Main Modal ─────────────────────────────────────────────────────────── */
const CommunityConnectModal = ({ isOpen, onClose }) => {
  const { customerId } = useAuth();

  const [step, setStep]             = useState('list');
  const [members, setMembers]       = useState([]);
  const [membersLoading, setML]     = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMEmail]    = useState('');
  const [devOtp, setDevOtp]         = useState('');
  const [otp, setOtp]               = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(0);
  const [isLoading, setIsLoading]   = useState(false);

  /* lifecycle */
  useEffect(() => {
    if (isOpen) { setStep('list'); resetForm(); fetchMembers(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setTimeout(() => setResendTimer(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const resetForm = () => {
    setMemberName(''); setMEmail(''); setDevOtp('');
    setOtp(['', '', '', '', '', '']); setResendTimer(0); setIsLoading(false);
  };

  const fetchMembers = async () => {
    try { setML(true); const r = await communityAPI.getMembers(); setMembers(r.data || []); }
    catch { setMembers([]); }
    finally { setML(false); }
  };

  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  /* ── send invite ── */
  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!memberName.trim())          { toast.error('Enter a name.'); return; }
    if (!isEmail(memberEmail.trim())) { toast.error('Enter a valid email.'); return; }
    try {
      setIsLoading(true);
      const r = await communityAPI.invite({ memberName: memberName.trim(), memberEmail: memberEmail.trim() });
      setDevOtp(r.data.dev_otp || '');
      toast.success('Invite OTP sent!');
      setStep('invite-otp'); setResendTimer(60);
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to send invite.'); }
    finally { setIsLoading(false); }
  };

  /* ── OTP helpers ── */
  const handleOtpChange = (idx, val) => {
    if (!/^\d?$/.test(val)) return;
    const n = [...otp]; n[idx] = val; setOtp(n);
    if (val && idx < 5) document.getElementById(`cc-otp-${idx + 1}`)?.focus();
  };
  const handleOtpKey = (idx, e) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0)
      document.getElementById(`cc-otp-${idx - 1}`)?.focus();
  };
  const handlePaste = (e) => {
    const paste = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!paste) return;
    const n = [...otp];
    paste.split('').forEach((ch, i) => { if (i < 6) n[i] = ch; });
    setOtp(n);
    document.getElementById(`cc-otp-${Math.min(paste.length, 5)}`)?.focus();
  };

  /* ── confirm OTP ── */
  const handleConfirm = async (e) => {
    e.preventDefault();
    const code = otp.join('');
    if (code.length < 6) { toast.error('Enter the full 6-digit code.'); return; }
    try {
      setIsLoading(true);
      await communityAPI.confirm({
        ownerCustomerId: customerId,
        memberEmail: memberEmail.trim(),
        otp: code,
        memberName: memberName.trim(),
      });
      toast.success(`${memberName} added to your community!`);
      await fetchMembers(); setStep('list'); resetForm();
    } catch (err) { toast.error(err.response?.data?.detail || 'Invalid OTP.'); }
    finally { setIsLoading(false); }
  };

  /* ── resend ── */
  const handleResend = async () => {
    if (resendTimer > 0) return;
    try {
      setIsLoading(true);
      const r = await communityAPI.invite({ memberName: memberName.trim(), memberEmail: memberEmail.trim() });
      setDevOtp(r.data.dev_otp || '');
      setOtp(['', '', '', '', '', '']);
      toast.success('OTP resent!'); setResendTimer(60);
      document.getElementById('cc-otp-0')?.focus();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to resend.'); }
    finally { setIsLoading(false); }
  };

  /* ── remove ── */
  const handleRemove = async (email, name) => {
    if (!window.confirm(`Remove ${name} from your community?`)) return;
    try {
      await communityAPI.removeMember(email);
      toast.success(`${name} removed.`);
      setMembers(prev => prev.filter(m => m.memberEmail !== email));
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to remove.'); }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-[420px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-200">

        {/* ── HEADER ── */}
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white leading-none mb-0.5">
                Community Connect
              </h2>
              <p className="text-[11px] text-slate-400 font-medium leading-none">
                Share reviews with family &amp; friends
              </p>
              <StepDots step={step} />
            </div>
          </div>
          <button
            onClick={onClose}
            className="mt-0.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── BODY ── */}
        <div className="px-6 py-5 overflow-y-auto max-h-[70vh] flex flex-col gap-5">

          {/* ════ STEP 1 — LIST ════ */}
          {step === 'list' && (
            <div className="flex flex-col gap-4">
              {/* sub-header row */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  {members.length > 0
                    ? `${members.length} Member${members.length > 1 ? 's' : ''}`
                    : 'Your Community'}
                </span>
                <button
                  onClick={() => { resetForm(); setStep('invite-form'); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Add Member
                </button>
              </div>

              {/* loading */}
              {membersLoading && (
                <div className="flex items-center justify-center py-12">
                  <RefreshCw className="w-6 h-6 text-teal-500 animate-spin" />
                </div>
              )}

              {/* empty state */}
              {!membersLoading && members.length === 0 && (
                <div className="flex flex-col items-center justify-center text-center py-10 gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <Users className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-600 dark:text-slate-400 text-sm">No members yet</p>
                    <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">
                      Invite family or friends to share product insights.
                    </p>
                  </div>
                  <button
                    onClick={() => { resetForm(); setStep('invite-form'); }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold rounded-xl transition-colors shadow-sm mt-1"
                  >
                    <UserPlus className="w-4 h-4" /> Invite Someone
                  </button>
                </div>
              )}

              {/* member list */}
              {!membersLoading && members.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {members.map((m) => (
                    <li
                      key={m.memberEmail}
                      className="flex items-center gap-3 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700/80 group"
                    >
                      <Avatar name={m.memberName} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate leading-snug">
                          {m.memberName}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 truncate leading-snug">
                          {m.memberEmail}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-2 py-0.5 rounded-full whitespace-nowrap">
                          <CheckCircle className="w-2.5 h-2.5" /> Verified
                        </span>
                        <button
                          onClick={() => handleRemove(m.memberEmail, m.memberName)}
                          title="Remove member"
                          className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* ════ STEP 2 — INVITE FORM ════ */}
          {step === 'invite-form' && (
            <div className="flex flex-col gap-5">
              {/* back link */}
              <button
                onClick={() => setStep('list')}
                className="self-start inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>

              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-white leading-tight">
                  Invite a member
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  We'll send a one-time code to their email to confirm.
                </p>
              </div>

              <form onSubmit={handleSendInvite} className="flex flex-col gap-4">
                <InputField label="Name" icon={User}>
                  <input
                    type="text"
                    placeholder="Their name"
                    value={memberName}
                    onChange={e => setMemberName(e.target.value)}
                    className={inputCls}
                  />
                </InputField>

                <InputField label="Gmail / Email" icon={Mail}>
                  <input
                    type="email"
                    placeholder="friend@gmail.com"
                    value={memberEmail}
                    onChange={e => setMEmail(e.target.value)}
                    className={inputCls}
                    autoComplete="email"
                  />
                </InputField>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold rounded-xl transition-all shadow-md disabled:opacity-50 disabled:pointer-events-none"
                >
                  {isLoading
                    ? <><RefreshCw className="w-4 h-4 animate-spin" /> Sending…</>
                    : <> Send Invite OTP <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>
            </div>
          )}

          {/* ════ STEP 3 — OTP VERIFY ════ */}
          {step === 'invite-otp' && (
            <div className="flex flex-col gap-5">
              {/* back link */}
              <button
                onClick={() => setStep('invite-form')}
                className="self-start inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Change email
              </button>

              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-white leading-tight">
                  Verify invite
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Code sent to{' '}
                  <span className="font-bold text-teal-600 dark:text-teal-400 break-all">{memberEmail}</span>.{' '}
                  Share it with <span className="font-bold text-slate-600 dark:text-slate-300">{memberName}</span> to confirm.
                </p>
              </div>

              {/* dev mode banner */}
              {devOtp && (
                <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-700 dark:text-amber-400 text-xs font-bold">
                  <span>Demo OTP:</span>
                  <span className="font-mono tracking-[0.3em] text-sm">{devOtp}</span>
                </div>
              )}

              <form onSubmit={handleConfirm} className="flex flex-col gap-5">
                {/* 6-box OTP */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-600" /> One-Time Code
                  </label>
                  <div
                    className="grid grid-cols-6 gap-2"
                    onPaste={handlePaste}
                  >
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        id={`cc-otp-${idx}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={e => handleOtpChange(idx, e.target.value)}
                        onKeyDown={e => handleOtpKey(idx, e)}
                        autoFocus={idx === 0}
                        className="aspect-square w-full text-center text-xl font-black bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-slate-900 dark:text-white transition-all"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || otp.join('').length < 6}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold rounded-xl transition-all shadow-md disabled:opacity-50 disabled:pointer-events-none"
                >
                  {isLoading
                    ? <><RefreshCw className="w-4 h-4 animate-spin" /> Verifying…</>
                    : <><CheckCircle className="w-4 h-4" /> Confirm &amp; Add Member</>}
                </button>

                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400">Didn't receive it?</span>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={isLoading || resendTimer > 0}
                    className="font-bold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 transition-colors disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommunityConnectModal;
