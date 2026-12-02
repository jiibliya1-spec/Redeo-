import { useEffect, useState } from 'react';
import { Navigation, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/store/useStore';
import { useI18n } from '@/lib/i18n';
import { useCity } from '@/lib/cities';
import { tripDeparture } from '@/lib/tripTime';
import { startShare, useShare } from '@/lib/tripShare';

interface DueTrip { id: string; from: string; to: string; passengers: number }

const DISMISS_KEY = 'redeo_ride_prompt_dismissed';
const BEFORE_MS = 30 * 60 * 1000;
const AFTER_MS = 3 * 3600 * 1000;

function dismissed(): string[] {
  try { return JSON.parse(sessionStorage.getItem(DISMISS_KEY) || '[]'); } catch { return []; }
}

/** Asks a driver to start live tracking when a trip with confirmed passengers is about to leave. */
export function DriverRidePrompt() {
  const { t, dir } = useI18n();
  const city = useCity();
  const user = useStore((s) => s.user);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const sharing = useShare((s) => s.session);
  const [due, setDue] = useState<DueTrip | null>(null);
  const [busy, setBusy] = useState(false);

  const isDriver = isAuthenticated && user?.role === 'driver';
  const uid = user?.id;

  useEffect(() => {
    if (!isDriver || !uid || sharing) { setDue(null); return; }
    let alive = true;
    const check = async () => {
      const day = 86400000;
      const iso = (ms: number) => new Date(ms).toISOString().split('T')[0];
      const now = Date.now();
      const { data: trips } = await supabase
        .from('trips')
        .select('id, from_location, to_location, departure_date, departure_time, status')
        .eq('driver_id', uid)
        .in('status', ['upcoming', 'active'])
        .gte('departure_date', iso(now - day))
        .lte('departure_date', iso(now + day));
      if (!alive || !trips) return;
      const skip = dismissed();
      const open = trips.filter((tr: any) => {
        if (skip.includes(tr.id)) return false;
        const dep = tripDeparture(tr.departure_date, tr.departure_time);
        return dep ? now >= dep.getTime() - BEFORE_MS && now <= dep.getTime() + AFTER_MS : false;
      });
      for (const tr of open as any[]) {
        const { count } = await supabase
          .from('bookings').select('id', { count: 'exact', head: true })
          .eq('trip_id', tr.id).eq('status', 'confirmed');
        if (!alive) return;
        if ((count ?? 0) > 0) { setDue({ id: tr.id, from: tr.from_location, to: tr.to_location, passengers: count ?? 0 }); return; }
      }
      setDue(null);
    };
    check();
    const id = window.setInterval(check, 60000);
    return () => { alive = false; clearInterval(id); };
  }, [isDriver, uid, sharing?.token]);

  if (!due || sharing) return null;

  const later = () => {
    try { sessionStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed(), due.id])); } catch { /* ignore */ }
    setDue(null);
  };
  const start = async () => {
    setBusy(true);
    try { await startShare(due.id, due.from, due.to); setDue(null); }
    catch { /* keep the prompt so the driver can retry */ }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-x-3 bottom-[84px] md:bottom-4 z-40 mx-auto max-w-md" dir={dir}>
      <div className="overflow-hidden rounded-2xl border border-[#FF6B00]/30 bg-[#14171D]/95 backdrop-blur-xl shadow-[0_10px_40px_rgba(0,0,0,0.55)] p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF6B00]/12">
            <Navigation className="h-[18px] w-[18px] text-[#FF6B00]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">{t('ride.prompt_title')}</p>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">{t('ride.prompt_msg', { from: city(due.from), to: city(due.to), n: due.passengers })}</p>
          </div>
          <button onClick={later} aria-label={t('ride.later')} className="text-[#6B7280] hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={start} disabled={busy} className="flex-1 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#FF8533] py-2.5 text-sm font-bold text-white disabled:opacity-60">{t('ride.start')}</button>
          <button onClick={later} className="rounded-xl bg-white/5 px-4 py-2.5 text-sm font-medium text-[#A0A0A0]">{t('ride.later')}</button>
        </div>
      </div>
    </div>
  );
}
