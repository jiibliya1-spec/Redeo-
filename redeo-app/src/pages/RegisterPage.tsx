import { takeReturnTo } from '@/lib/returnTo';
import { useState } from 'react';
import { authErrorKey } from '@/lib/errors';
import { Logo } from '@/components/Logo';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '@/store/useStore';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2, Mail, RefreshCw, CheckCircle2, Users } from 'lucide-react';
import { Car } from '@/components/icons/CarIcon';
import { supabase } from '@/lib/supabase';
import { Turnstile, turnstileEnabled } from '@/components/Turnstile';

export function RegisterPage() {
  const navigate = useNavigate();
  const { signUp, signIn } = useStore();
  const { t } = useI18n();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<'passenger' | 'driver'>('passenger');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [resending, setResending] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (step === 1) {
      if (!name.trim() || !email.trim() || !phone.trim() || !password.trim()) {
        toast.error(t('ui.please_fill_in_18f5'));
        return;
      }
      if (password.length < 6) {
        toast.error(t('ui.password_must_be_d2a8'));
        return;
      }
      setStep(2);
      return;
    }

    if (!agreed) {
      toast.error(t('ui.please_agree_to_bc88'));
      return;
    }

    if (turnstileEnabled && !captcha) { toast.error(t('auth.captcha_wait')); return; }
    setIsLoading(true);
    const result = await signUp(email, password, name, phone, role, captcha || undefined);

    if (result.success) {
      if (result.needsConfirmation) {
        // Email confirmation required — show confirmation screen
        setStep(3);
      } else {
        // Auto-confirmed — go to dashboard directly
        toast.success(t('ui.account_created_welcome_a49a'));
        const back = takeReturnTo();
        if (back && role !== 'driver') navigate(back);
        else if (role === 'driver') navigate('/driver');
        else navigate('/dashboard');
      }
    } else {
      toast.error(t(authErrorKey(result.error)));
      setCaptchaReset(n => n + 1);
    }

    setIsLoading(false);
  };

  const finishAfterLogin = () => {
    toast.success(t('ui.account_created_welcome_a49a'));
    const back = takeReturnTo();
    if (back && role !== 'driver') navigate(back);
    else if (role === 'driver') navigate('/driver');
    else navigate('/dashboard');
  };

  const handleVerifyCode = async () => {
    const token = code.replace(/\D/g, '');
    if (token.length < 6) { toast.error(t('reg.code_invalid')); return; }
    setVerifying(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) {
      setVerifying(false);
      toast.error(t('reg.code_invalid'));
      return;
    }
    // Email is confirmed: sign in with the credentials just entered so the app loads the profile.
    const res = await signIn(email, password);
    setVerifying(false);
    if (res.success) finishAfterLogin();
    else { toast.success(t('reg.code_ok_login')); navigate('/login'); }
  };

  const handleResend = async () => {
    setResending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.origin + '/dashboard', ...(captcha ? { captchaToken: captcha } : {}) },
    });
    setCaptchaReset(n => n + 1);
    if (error) {
      toast.error(t('ui.failed_to_resend_9329') + t(authErrorKey(error.message)));
    } else {
      toast.success(t('ui.confirmation_email_resent_5633'));
    }
    setResending(false);
  };

  const stepLabels = ['Info', 'Confirm', 'Email'];

  return (
    <div className="min-h-screen bg-[#0F1115] flex items-center justify-center px-4 pt-16 pb-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <Logo className="w-10 h-10" />
            <span className="text-2xl font-semibold text-white">
              Re<span className="text-[#FF6B00]">deo</span>
            </span>
          </Link>
          {step < 3 && (
            <>
              <h1 className="text-2xl font-bold text-white">
                {step === 1 ? t('auth.create_account') : 'Almost there'}
              </h1>
              <p className="text-sm text-[#A0A0A0] mt-1">
                {step === 1 ? t('auth.no_account') : 'Review and confirm'}
              </p>
            </>
          )}
        </div>

        {/* Step indicator */}
        {step < 3 && (
          <div className="flex items-center gap-2 mb-8">
            {stepLabels.slice(0, 2).map((label, i) => {
              const n = i + 1;
              const done = step > n;
              const active = step === n;
              return (
                <div key={n} className="flex items-center gap-2 flex-1">
                  <div className={`flex items-center gap-1.5 ${active ? 'text-[#FF6B00]' : done ? 'text-green-400' : 'text-[#A0A0A0]'}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border ${active ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#FF6B00]' : done ? 'border-green-400 bg-green-400/10' : 'border-white/10'}`}>
                      {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : n}
                    </div>
                    <span className="text-xs hidden sm:block">{label}</span>
                  </div>
                  {n < 2 && <div className={`flex-1 h-[2px] rounded-full ${done ? 'bg-green-400' : step > n ? 'bg-[#FF6B00]' : 'bg-white/10'}`} />}
                </div>
              );
            })}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* ── Step 3: Check your email ── */}
          {step === 3 && (
            <motion.div
              key="email-confirm"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', delay: 0.1, stiffness: 200 }}
                className="w-24 h-24 bg-[#FF6B00]/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-[#FF6B00]/20"
              >
                <Mail className="w-12 h-12 text-[#FF6B00]" />
              </motion.div>

              <h2 className="text-2xl font-bold text-white mb-2">{t('ui.check_your_inbox_a11e')}</h2>
              <p className="text-[#A0A0A0] text-sm mb-1">{t('reg.sent_to')}</p>
              <p className="text-white font-semibold mb-6 text-base">{email}</p>

              <div className="mb-5">
                <p className="text-sm text-[#A0A0A0] mb-3">{t('reg.code_prompt')}</p>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  inputMode="numeric" autoComplete="one-time-code" dir="ltr" placeholder="000000"
                  className="bg-[#1B1F27] border-white/10 text-white text-center text-2xl tracking-[0.4em] h-14 rounded-xl"
                />
                <Button onClick={handleVerifyCode} disabled={verifying || code.length < 6} className="w-full mt-3 bg-[#FF6B00] hover:bg-[#E56000] text-white rounded-xl h-12 font-semibold disabled:opacity-50">
                  {verifying ? <Loader2 className="w-5 h-5 animate-spin" /> : t('reg.code_btn')}
                </Button>
                <p className="text-xs text-[#A0A0A0] mt-3">{t('reg.code_or_link')}</p>
              </div>

              <div className="bg-[#1B1F27] rounded-2xl border border-white/5 p-5 mb-6 text-left space-y-3">
                {[
                  { n: '1', text: t('reg.step1') },
                  { n: '2', text: t('reg.step2') },
                  { n: '3', text: t('reg.step3') },
                ].map((step) => (
                  <div key={step.n} className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-[#FF6B00]/10 text-[#FF6B00] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {step.n}
                    </div>
                    <p className="text-sm text-[#A0A0A0]">{step.text}</p>
                  </div>
                ))}
              </div>

              <div className="mb-3"><Turnstile onToken={setCaptcha} resetKey={captchaReset} /></div>
              <Button
                onClick={handleResend}
                disabled={resending}
                variant="outline"
                className="w-full border-white/10 text-[#A0A0A0] hover:bg-white/5 rounded-xl h-12 mb-3"
              >
                {resending
                  ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending…</>
                  : <><RefreshCw className="w-4 h-4 mr-2" />{t('ui.resend_confirmation_email_c2e8')}</>
                }
              </Button>

              <p className="text-xs text-[#A0A0A0]">
                Wrong email?{' '}
                <button
                  onClick={() => { setStep(1); setEmail(''); setPassword(''); }}
                  className="text-[#FF6B00] hover:underline"
                >
                  Go back and edit
                </button>
              </p>

              <div className="mt-6 pt-6 border-t border-white/5">
                <p className="text-sm text-[#A0A0A0]">
                  Already confirmed?{' '}
                  <Link to="/login" className="text-[#FF6B00] hover:underline font-medium">
                    Sign in
                  </Link>
                </p>
              </div>
            </motion.div>
          )}

          {/* ── Steps 1 & 2 ── */}
          {step < 3 && (
            <motion.form
              key={`step-${step}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {step === 1 && (
                <>
                  {/* Role picker */}
                  <div className="grid grid-cols-2 gap-3 mb-2">
                    {([
                      { value: 'passenger', label: t('auth.passenger'), icon: Users },
                      { value: 'driver', label: t('auth.driver'), icon: Car },
                    ] as const).map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setRole(r.value)}
                        className={`p-4 rounded-xl border text-center transition-all ${
                          role === r.value
                            ? 'border-[#FF6B00]/50 bg-[#FF6B00]/5'
                            : 'border-white/5 hover:border-white/10'
                        }`}
                      >
                        <r.icon className={`w-6 h-6 mx-auto mb-2 ${role === r.value ? 'text-[#FF6B00]' : 'text-[#A0A0A0]'}`} />
                        <p className="text-sm text-white font-medium">{r.label}</p>
                      </button>
                    ))}
                  </div>

                  <div>
                    <Label className="text-sm text-[#A0A0A0] mb-2 block">{t('auth.name')}</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ui.your_name_221e')} className="bg-[#1B1F27] border-white/10 text-white placeholder:text-[#A0A0A0]/40 h-12 rounded-xl" required />
                  </div>
                  <div>
                    <Label className="text-sm text-[#A0A0A0] mb-2 block">{t('auth.email')}</Label>
                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.ma" className="bg-[#1B1F27] border-white/10 text-white placeholder:text-[#A0A0A0]/40 h-12 rounded-xl" required />
                  </div>
                  <div>
                    <Label className="text-sm text-[#A0A0A0] mb-2 block">{t('auth.phone')}</Label>
                    <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+212 6XX XXX XXX" className="bg-[#1B1F27] border-white/10 text-white placeholder:text-[#A0A0A0]/40 h-12 rounded-xl" required />
                  </div>
                  <div>
                    <Label className="text-sm text-[#A0A0A0] mb-2 block">{t('auth.password')}</Label>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('ui.min_6_characters_9c51')}
                        className="bg-[#1B1F27] border-white/10 text-white placeholder:text-[#A0A0A0]/40 h-12 rounded-xl pr-10"
                        required minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A0A0A0]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="bg-[#1B1F27] rounded-xl p-4 border border-[#FF6B00]/20 mb-4">
                    <p className="text-sm text-white font-medium">{name}</p>
                    <p className="text-xs text-[#A0A0A0]">{email} · {phone}</p>
                    <p className="text-xs text-[#FF6B00] mt-1 capitalize">
                      {t('auth.role')}: {role === 'passenger' ? t('auth.passenger') : t('auth.driver')}
                    </p>
                  </div>
                  <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-white/5 hover:border-white/10">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 rounded border-white/20"
                    />
                    <span className="text-sm text-[#A0A0A0]">
                      {t('reg.agree_pre')} <span className="text-[#FF6B00]">{t('reg.terms')}</span> {t('reg.and')}{' '}
                      <span className="text-[#FF6B00]">{t('reg.privacy')}</span>. {t('reg.agree_post')}
                    </span>
                  </label>
                </>
              )}

              <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
              <Button
                type="submit"
                disabled={isLoading || (step === 2 && !agreed)}
                className="w-full bg-[#FF6B00] text-white hover:bg-[#E56000] rounded-xl h-12 font-semibold disabled:opacity-50 mt-2"
              >
                {isLoading
                  ? <Loader2 className="w-5 h-5 animate-spin" />
                  : step === 1 ? 'Continue' : t('auth.register_btn')
                }
              </Button>

              {step === 2 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                  className="w-full border-white/10 text-[#A0A0A0] hover:bg-white/5 rounded-xl h-12"
                >
                  Back
                </Button>
              )}
            </motion.form>
          )}
        </AnimatePresence>

        {step < 3 && (
          <p className="text-center text-sm text-[#A0A0A0] mt-6">
            {t('auth.has_account')}{' '}
            <Link to="/login" className="text-[#FF6B00] hover:underline font-medium">
              {t('auth.login_now')}
            </Link>
          </p>
        )}
      </motion.div>
    </div>
  );
}
