import { useEffect, useRef } from 'react';

const SITE_KEY = (import.meta as any).env?.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const turnstileEnabled = !!SITE_KEY;

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if ((window as any).turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC; s.async = true; s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { scriptPromise = null; reject(new Error('turnstile')); };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

/** Invisible-by-default bot check. Renders nothing when VITE_TURNSTILE_SITE_KEY is not set. */
export function Turnstile({ onToken, resetKey = 0 }: { onToken: (token: string | null) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const idRef = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;
    loadScript().then(() => {
      if (cancelled || !ref.current) return;
      const ts = (window as any).turnstile;
      if (idRef.current) { try { ts.remove(idRef.current); } catch { /* ignore */ } }
      idRef.current = ts.render(ref.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        callback: (tok: string) => onToken(tok),
        'expired-callback': () => onToken(null),
        'error-callback': () => onToken(null),
      });
    }).catch(() => onToken(null));
    return () => {
      cancelled = true;
      if (idRef.current) { try { (window as any).turnstile?.remove(idRef.current); } catch { /* ignore */ } idRef.current = null; }
      onToken(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={ref} className="flex justify-center min-h-[65px]" />;
}
