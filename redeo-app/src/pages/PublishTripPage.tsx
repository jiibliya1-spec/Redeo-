import { useState, useEffect, useCallback } from 'react';
import { useCity } from '@/lib/cities';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '@/store/useStore';
import { useI18n } from '@/lib/i18n';
import { apiPost, apiGet, supabase } from '@/lib/supabase';
import { walletBlocksPublishing } from '@/lib/wallet';
import { CityPicker } from '@/components/CityPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import type { Trip } from '@/types';
import {
  ArrowLeft, Plus, Loader2, MapPin, Calendar, Clock,
  DollarSign, Users, CarFront, ChevronRight,
  Shield, ShieldCheck, ShieldAlert,
} from 'lucide-react';



import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
  // ─── Moroccan city distances (km, approximate) ───
  const CITY_DISTANCES: Record<string, Record<string, number>> = {
    'Casablanca': { 'Rabat': 90, 'Marrakech': 240, 'Tanger': 340, 'Agadir': 460, 'Fes': 290, 'Oujda': 540, 'Meknes': 240, 'El Jadida': 100, 'Safi': 185, 'Kenitra': 80, 'Tetouan': 380, 'Nador': 590 },
    'Rabat':      { 'Casablanca': 90, 'Marrakech': 320, 'Tanger': 250, 'Agadir': 550, 'Fes': 200, 'Oujda': 490, 'Meknes': 145, 'El Jadida': 185, 'Safi': 280, 'Kenitra': 40, 'Tetouan': 290, 'Nador': 540 },
    'Marrakech':  { 'Casablanca': 240, 'Rabat': 320, 'Tanger': 570, 'Agadir': 230, 'Fes': 530, 'Oujda': 760, 'Meknes': 465, 'El Jadida': 175, 'Safi': 155, 'Kenitra': 360, 'Tetouan': 610, 'Nador': 810 },
    'Tanger':     { 'Casablanca': 340, 'Rabat': 250, 'Marrakech': 570, 'Agadir': 790, 'Fes': 310, 'Oujda': 620, 'Meknes': 295, 'El Jadida': 430, 'Safi': 520, 'Kenitra': 210, 'Tetouan': 60, 'Nador': 415 },
    'Agadir':     { 'Casablanca': 460, 'Rabat': 550, 'Marrakech': 230, 'Tanger': 790, 'Fes': 730, 'Oujda': 970, 'Meknes': 670, 'El Jadida': 370, 'Safi': 270, 'Kenitra': 580, 'Tetouan': 840, 'Nador': 1020 },
    'Fes':        { 'Casablanca': 290, 'Rabat': 200, 'Marrakech': 530, 'Tanger': 310, 'Agadir': 730, 'Oujda': 360, 'Meknes': 65, 'El Jadida': 370, 'Safi': 450, 'Kenitra': 160, 'Tetouan': 365, 'Nador': 375 },
    'Oujda':      { 'Casablanca': 540, 'Rabat': 490, 'Marrakech': 760, 'Tanger': 620, 'Agadir': 970, 'Fes': 360, 'Meknes': 380, 'El Jadida': 625, 'Safi': 710, 'Kenitra': 455, 'Tetouan': 640, 'Nador': 155 },
    'Meknes':     { 'Casablanca': 240, 'Rabat': 145, 'Marrakech': 465, 'Tanger': 295, 'Agadir': 670, 'Fes': 65, 'Oujda': 380, 'El Jadida': 320, 'Safi': 395, 'Kenitra': 130, 'Tetouan': 350, 'Nador': 440 },
    'El Jadida':  { 'Casablanca': 100, 'Rabat': 185, 'Marrakech': 175, 'Tanger': 430, 'Agadir': 370, 'Fes': 370, 'Oujda': 625, 'Meknes': 320, 'Safi': 90, 'Kenitra': 175, 'Tetouan': 475, 'Nador': 680 },
    'Safi':       { 'Casablanca': 185, 'Rabat': 280, 'Marrakech': 155, 'Tanger': 520, 'Agadir': 270, 'Fes': 450, 'Oujda': 710, 'Meknes': 395, 'El Jadida': 90, 'Kenitra': 265, 'Tetouan': 565, 'Nador': 760 },
    'Kenitra':    { 'Casablanca': 80, 'Rabat': 40, 'Marrakech': 360, 'Tanger': 210, 'Agadir': 580, 'Fes': 160, 'Oujda': 455, 'Meknes': 130, 'El Jadida': 175, 'Safi': 265, 'Tetouan': 255, 'Nador': 500 },
    'Tetouan':    { 'Casablanca': 380, 'Rabat': 290, 'Marrakech': 610, 'Tanger': 60, 'Agadir': 840, 'Fes': 365, 'Oujda': 640, 'Meknes': 350, 'El Jadida': 475, 'Safi': 565, 'Kenitra': 255, 'Nador': 470 },
    'Nador':      { 'Casablanca': 590, 'Rabat': 540, 'Marrakech': 810, 'Tanger': 415, 'Agadir': 1020, 'Fes': 375, 'Oujda': 155, 'Meknes': 440, 'El Jadida': 680, 'Safi': 760, 'Kenitra': 500, 'Tetouan': 470 },
  };

  // ─── Suggest price per seat based on distance (MAD) ───
  function getSuggestedPrice(from: string, to: string): { km: number; min: number; suggested: number; max: number } | null {
    const km = CITY_DISTANCES[from]?.[to] ?? CITY_DISTANCES[to]?.[from];
    if (!km) return null;
    // Moroccan market reference: bus/train between big cities ≈ 0.40-0.45 MAD/km.
    // Carpooling must stay clearly under that: cost-sharing only, never a profit trip.
    const round5 = (v: number) => Math.round(v / 5) * 5;
    const min       = Math.max(15, round5(km * 0.25));
    const suggested = Math.max(20, round5(km * 0.32));
    const max       = Math.max(25, round5(km * 0.40));
    return { km, min, suggested, max };
  }
  
// All trips are stored in Supabase only - no localStorage

export function PublishTripPage() {
  const city = useCity();
  const navigate = useNavigate();
  const { user } = useStore();
  const { t, dir } = useI18n();

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [arrival, setArrival] = useState('');
  const [price, setPrice] = useState('');
  const [seats, setSeats] = useState('3');
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [meetingPoint, setMeetingPoint] = useState('');
  const [womenOnly, setWomenOnly] = useState(false);
  const [vehicles, setVehicles] = useState<{ id: string; make: string; model: string; color: string; plate: string }[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [staged, setStaged] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState('0');
  const [published, setPublished] = useState<{ id: string; from: string; to: string; date: string; time: string; seats: number; price: number; count: number } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [recentTrips, setRecentTrips] = useState<Trip[]>([]);
  const [priceSuggestion, setPriceSuggestion] = useState<{ km: number; min: number; suggested: number; max: number } | null>(null);

  // ─── Price suggestion when route is selected ───
    useEffect(() => {
      if (from && to && from !== to) {
        setPriceSuggestion(getSuggestedPrice(from, to));
      } else {
        setPriceSuggestion(null);
      }
    }, [from, to]);

    // ─── Verification check (fresh from Supabase) ───
  const [isChecking, setIsChecking] = useState(true);
  const [canPublish, setCanPublish] = useState(false);
  const [verifStatus, setVerifStatus] = useState<string>('unverified');
  const [verifMessage, setVerifMessage] = useState('');

  // ─── Recalculate price suggestion when route changes ───
    useEffect(() => {
      if (from && to && from !== to) {
        setPriceSuggestion(getSuggestedPrice(from, to));
      } else {
        setPriceSuggestion(null);
      }
    }, [from, to]);

    // ─── Fetch verification status DIRECTLY from Supabase ───
  const checkVerification = useCallback(async () => {
    if (!user?.id) {
      setIsChecking(false);
      return;
    }

    setIsChecking(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const jwt = sessionData.session?.access_token || '';

      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?select=is_verified,verification_status,role&id=eq.${user.id}&limit=1`,
        {
          headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${jwt}`,
          },
        }
      );

      if (!res.ok) {
        console.error('[PublishTripPage] Check failed:', res.status);
        // Fallback: use cached user state
        const cachedOk = user.is_verified === true ||
          user.verification_status === 'verified' ||
          user.verification_status === 'approved';
        setCanPublish(cachedOk);
        setVerifStatus(user.verification_status || 'unverified');
        setIsChecking(false);
        return;
      }

      const data = await res.json();
      if (!data || data.length === 0) {
        setCanPublish(false);
        setVerifStatus('unverified');
        setVerifMessage('publish.msg_profile');
        setIsChecking(false);
        return;
      }

      const profile = data[0];
      const status = profile.verification_status || 'unverified';
      const isVerified = profile.is_verified === true;

      console.log('[PublishTripPage] Fresh check:', { status, isVerified, role: profile.role });

      setVerifStatus(status);

      // ─── AUTHORIZATION LOGIC ───
      if (status === 'verified' || status === 'approved' || isVerified) {
        setCanPublish(true);
        setVerifMessage('');
      } else if (status === 'pending' || status === 'submitted') {
        // Staged verification: licence + a car photo already sent -> publishing allowed while the rest is reviewed
        const { data: docs } = await supabase.from('verifications').select('doc_type,status').eq('user_id', user.id);
        const sent = (docs || []).filter((d: any) => d.status !== 'rejected').map((d: any) => d.doc_type);
        const stagedOk = sent.includes('driver_license') && (sent.includes('car_photo_front') || sent.includes('car_photo_back'));
        setStaged(stagedOk);
        setCanPublish(stagedOk);
        setVerifMessage(stagedOk ? '' : 'publish.msg_review');
      } else if (status === 'rejected') {
        setCanPublish(false);
        setVerifMessage('publish.msg_rejected');
      } else {
        setCanPublish(false);
        setVerifMessage('publish.msg_required');
      }
    } catch (err: any) {
      console.error('[PublishTripPage] Error:', err.message);
      // Fallback to cached state
      const cachedOk = user.is_verified === true ||
        user.verification_status === 'verified' ||
        user.verification_status === 'approved';
      setCanPublish(cachedOk);
      setVerifStatus(user.verification_status || 'unverified');
    }
    setIsChecking(false);
  }, [user?.id, user?.is_verified, user?.verification_status]);

  // Check on mount
  useEffect(() => {
    checkVerification();
  }, [checkVerification]);

  // Driver's saved vehicles (shown to passengers before booking)
  useEffect(() => {
    if (!user?.id) return;
    supabase.from('driver_vehicles').select('id,make,model,color,plate').eq('user_id', user.id).order('created_at')
      .then(({ data }) => {
        const list = (data || []) as any[];
        setVehicles(list);
        if (list.length === 1) setVehicleId(list[0].id);
      });
  }, [user?.id]);

  // Load recent trips from Supabase
  useEffect(() => {
    if (!user?.id) return;
    const loadTrips = async () => {
      try {
        const data = await apiGet('trips', { eq: { driver_id: user.id }, order: 'created_at', ascending: false });
        setRecentTrips((data || []).slice(0, 5));
      } catch (e) { console.error('Failed to load trips:', e); }
    };
    loadTrips();
  }, [user?.id]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!from || !to) { toast.error(t('common.select_city')); return; }

    // Double-check before publishing
    if (!canPublish) {
      toast.error(t('ui.please_complete_verification_fa77'));
      navigate('/verification');
      return;
    }
    const wb = await walletBlocksPublishing(user.id);
    if (wb.blocked) {
      toast.error(t('wallet.low_publish'));
      navigate('/wallet');
      return;
    }

    if (from === to) {
      toast.error(t('ui.departure_and_arrival_d020'));
      return;
    }

    setIsPublishing(true);

    try {
      const tripData: any = {
        driver_id: user.id,
        from_location: from,
        to_location: to,
        departure_date: date,
        departure_time: time,
        arrival_time: arrival || '',
        price: parseFloat(price),
        available_seats: parseInt(seats),
        total_seats: parseInt(seats),
        status: 'upcoming',
      };

      // New optional fields are only sent when used (keeps old rows/DB compatible)
      const veh = vehicles.find(v => v.id === vehicleId);
      if (veh) { tripData.vehicle_info = [veh.make, veh.model, veh.color].filter(Boolean).join(' '); if (veh.plate) tripData.car_plate = veh.plate; }
      if (meetingPoint.trim()) tripData.meeting_point = meetingPoint.trim();
      if (womenOnly) tripData.women_only = true;

      // Save to Supabase via REST API with JWT
      const result = await apiPost('trips', tripData);
      if (!result || !result[0]?.id) {
        throw new Error(t('publish.failed_save'));
      }
      let count = 1;
      // Weekly repeat: one separate trip per week (max 8), each can be cancelled on its own
      const extra = Math.min(8, Math.max(0, parseInt(repeatWeeks) || 0)) - 1;
      for (let i = 1; i <= extra; i++) {
        const d = new Date(date + 'T00:00:00');
        d.setDate(d.getDate() + 7 * i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        try { await apiPost('trips', { ...tripData, departure_date: iso }); count++; } catch { break; }
      }

      setPublished({ id: result[0].id, from, to, date, time, seats: parseInt(seats), price: parseFloat(price), count });
      toast.success(count > 1 ? t('publish.published_n', { n: count }) : t('ui.trip_published_13be'));
      setRepeatWeeks('0');
      setFrom(''); setTo(''); setDate(''); setTime(''); setArrival(''); setPrice(''); setSeats('3'); setDistance(''); setDuration(''); setMeetingPoint(''); setWomenOnly(false);
    } catch (err: any) {
      if (String(err?.message).includes('wallet_low')) { toast.error(t('wallet.low_publish')); navigate('/wallet'); }
      else toast.error(err.message || t('publish.failed'));
    }
    setIsPublishing(false);
  };

  // ─── LOADING STATE ───
  if (isChecking) {
    return (
      <div className="min-h-screen bg-[#0F1115] pt-20 pb-24 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-[#FF6B00] animate-spin mx-auto mb-4" />
          <p className="text-[#A0A0A0]">{t('ui.checking_verification_status_4319')}</p>
        </div>
      </div>
    );
  }

  // ─── NOT VERIFIED → SHOW BLOCKING MESSAGE ───
  if (!canPublish) {
    return (
      <div className="min-h-screen bg-[#0F1115] pt-20 pb-24">
        <div className="max-w-lg mx-auto px-4 sm:px-6 py-8">
          <div className="flex items-center gap-4 mb-8">
            <button onClick={() => navigate('/')} className="p-2 rounded-xl hover:bg-white/5">
              <ArrowLeft className="w-5 h-5 text-[#A0A0A0] rtl:rotate-180" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-white" dir={dir}>{t('ui.offer_a_ride_de07')}</h1>
              <p className="text-sm text-[#A0A0A0]">{t('ui.share_your_journey_6220')}</p>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#1B1F27] rounded-2xl border border-white/5 p-8 text-center"
          >
            {/* Status Icon */}
            <div className="w-16 h-16 rounded-2xl bg-[#FF6B00]/10 flex items-center justify-center mx-auto mb-4">
              {verifStatus === 'pending' || verifStatus === 'submitted' ? (
                <ShieldCheck className="w-8 h-8 text-blue-400" />
              ) : verifStatus === 'rejected' ? (
                <ShieldAlert className="w-8 h-8 text-red-400" />
              ) : (
                <Shield className="w-8 h-8 text-[#FF6B00]" />
              )}
            </div>

            {/* Title */}
            <h2 className="text-xl font-bold text-white mb-2">
              {verifStatus === 'pending' || verifStatus === 'submitted'
                ? t('verif.under_review')
                : verifStatus === 'rejected'
                ? t('verif.rejected_title')
                : t('verif.required_title')}
            </h2>

            {/* Message */}
            <p className="text-sm text-[#A0A0A0] mb-6 leading-relaxed">
              {verifMessage ? t(verifMessage) : ''}
            </p>

            {/* Status Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 mb-6">
              <span className="text-xs text-[#A0A0A0]">{t('verif.current_status')}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                verifStatus === 'verified' || verifStatus === 'approved'
                  ? 'bg-green-500/10 text-green-400'
                  : verifStatus === 'pending' || verifStatus === 'submitted'
                  ? 'bg-blue-500/10 text-blue-400'
                  : verifStatus === 'rejected'
                  ? 'bg-red-500/10 text-red-400'
                  : 'bg-white/5 text-[#A0A0A0]'
              }`}>
                {t(`verif.s.${verifStatus}`) === `verif.s.${verifStatus}` ? verifStatus : t(`verif.s.${verifStatus}`)}
              </span>
            </div>

            {/* Action Button */}
            <div className="space-y-3">
              <Button
                onClick={() => navigate('/verification')}
                className="w-full bg-[#FF6B00] text-white hover:bg-[#E56000] rounded-xl h-12 font-semibold"
              >
                {verifStatus === 'rejected'
                  ? t('verif.update_docs')
                  : verifStatus === 'pending' || verifStatus === 'submitted'
                  ? t('verif.view_status')
                  : t('verif.start')}
              </Button>

              <Button
                onClick={checkVerification}
                variant="outline"
                className="w-full border-white/10 text-[#A0A0A0] hover:bg-white/5 rounded-xl"
              >
                {t('verif.refresh')}
              </Button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ─── VERIFIED → SHOW PUBLISH FORM ───
  return (
    <div className="min-h-screen bg-[#0F1115] pt-20 pb-24">
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button onClick={() => navigate('/')} className="p-2 rounded-xl hover:bg-white/5">
            <ArrowLeft className="w-5 h-5 text-[#A0A0A0] rtl:rotate-180" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white" dir={dir}>{t('ui.offer_a_ride_de07')}</h1>
            <p className="text-sm text-[#A0A0A0]">{t('ui.share_your_journey_6220')}</p>
          </div>
          {/* Verified Badge */}
          <div className="ml-auto">
            <span className="flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-green-500/10 text-green-400 font-medium">
              <ShieldCheck className="w-3 h-3" /> {t('profile.verified')}
            </span>
          </div>
        </div>

        {/* Publish Form */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-[#1B1F27] rounded-2xl border border-white/5 p-6">
          {published && (
            <div className="mb-4 rounded-2xl border border-green-500/30 bg-green-500/10 p-4">
              <p className="text-sm font-semibold text-green-400 mb-1">{t('publish.share_title')}</p>
              <p className="text-xs text-[#A0A0A0] mb-3">{t('publish.share_hint')}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  const url = `${window.location.origin}/trip/${published.id}`;
                  const msg = t('share.wa_driver_msg', { from: city(published.from), to: city(published.to), date: published.date, time: published.time, seats: published.seats, price: published.price, url });
                  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
                }} className="flex-1 h-10 rounded-xl bg-green-600 text-white text-sm font-semibold">WhatsApp</button>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/trip/${published.id}`).then(() => toast.success(t('publish.copied'))).catch(() => {}); }}
                  className="h-10 px-4 rounded-xl border border-white/15 text-white text-sm">{t('publish.copy_link')}</button>
              </div>
            </div>
          )}
          <form onSubmit={handlePublish} className="space-y-4">
            {/* Route */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.from')}
                </Label>
                <CityPicker value={from} onChange={setFrom} placeholder={t('common.select_city')} className="w-full bg-[#0F1115] border border-white/10 text-white rounded-xl h-11 px-3 text-sm outline-none appearance-none" />
              </div>
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.to')}
                </Label>
                <CityPicker value={to} onChange={setTo} exclude={from} placeholder={t('common.select_city')} className="w-full bg-[#0F1115] border border-white/10 text-white rounded-xl h-11 px-3 text-sm outline-none appearance-none" />
              </div>
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.date')}
                </Label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} min={new Date().toISOString().split('T')[0]} className="w-full h-11 px-3 bg-[#0F1115] border border-white/10 text-white rounded-xl text-sm outline-none" required />
              </div>
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.time')}
                </Label>
                <input type="time" value={time} onChange={e => setTime(e.target.value)} className="w-full h-11 px-3 bg-[#0F1115] border border-white/10 text-white rounded-xl text-sm outline-none" required />
              </div>
            </div>

            <div>
              <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.arrival')}
              </Label>
              <input type="time" value={arrival} onChange={e => setArrival(e.target.value)} className="w-full h-11 px-3 bg-[#0F1115] border border-white/10 text-white rounded-xl text-sm outline-none" />
              <p className="text-[11px] text-[#6B7280] mt-1">{t('driver.arrival_hint')}</p>
            </div>

            {/* Price & Seats */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.price')}
                </Label>
                <Input type="number" min="1" value={price} onChange={e => setPrice(e.target.value)} placeholder="100" className="bg-[#0F1115] border-white/10 text-white rounded-xl" required />
              </div>
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('driver.seats')}
                </Label>
                <select value={seats} onChange={e => setSeats(e.target.value)} className="w-full bg-[#0F1115] border border-white/10 text-white rounded-xl h-11 px-3 text-sm outline-none appearance-none">
                  {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            {/* ─── Price Suggestions ─── */}
              {priceSuggestion && (
                <div className="bg-[#0F1115] border border-[#FF6B00]/20 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#FF6B00]">{t('publish.suggested')}</span>
                    <span className="text-xs text-[#A0A0A0]">{t('publish.suggested_note', { km: priceSuggestion.km })}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: t('publish.economy'), value: priceSuggestion.min, color: 'text-blue-400' },
                      { label: t('ui.recommended_6548'), value: priceSuggestion.suggested, color: 'text-[#FF6B00]' },
                      { label: t('ui.comfortable_2416'), value: priceSuggestion.max, color: 'text-green-400' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setPrice(String(opt.value))}
                        className={`rounded-xl border p-2 text-center transition-all ${
                          price === String(opt.value)
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10'
                            : 'border-white/10 hover:border-white/20'
                        }`}
                      >
                        <p className={`text-sm font-bold ${opt.color}`}>{opt.value} <span className="text-[10px] font-normal text-[#A0A0A0]">{t('trip.price')}</span></p>
                        <p className="text-[10px] text-white mt-0.5 font-medium">{opt.label}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Distance & Duration */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 block">{t('driver.distance')}</Label>
                <Input type="text" value={distance} onChange={e => setDistance(e.target.value)} placeholder={t('publish.distance_ph')} className="bg-[#0F1115] border-white/10 text-white rounded-xl" />
              </div>
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 block">{t('driver.duration')}</Label>
                <Input type="text" value={duration} onChange={e => setDuration(e.target.value)} placeholder={t('publish.duration_ph')} className="bg-[#0F1115] border-white/10 text-white rounded-xl" />
              </div>
            </div>

            {/* Vehicle (plate shown to passengers) */}
            {vehicles.length > 0 && (
              <div>
                <Label className="text-sm text-[#A0A0A0] mb-1.5 block">{t('publish.vehicle_pick')}</Label>
                <select value={vehicleId} onChange={e => setVehicleId(e.target.value)} className="w-full bg-[#0F1115] border border-white/10 text-white rounded-xl h-11 px-3 text-sm outline-none">
                  <option value="">{t('publish.vehicle_none')}</option>
                  {vehicles.map(v => <option key={v.id} value={v.id}>{[v.make, v.model, v.color].filter(Boolean).join(' ')}{v.plate ? ` · ${v.plate}` : ''}</option>)}
                </select>
              </div>
            )}

            {/* Meeting point */}
            <div>
              <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('publish.meeting_point')}
              </Label>
              <Input type="text" maxLength={120} value={meetingPoint} onChange={e => setMeetingPoint(e.target.value)} placeholder={t('publish.meeting_ph')} className="bg-[#0F1115] border-white/10 text-white rounded-xl" />
              <p className="text-[11px] text-[#6B7280] mt-1">{t('publish.meeting_hint')}</p>
            </div>

            {/* Women only */}
            <label className="flex items-start gap-3 rounded-xl border border-white/10 p-3 cursor-pointer">
              <input type="checkbox" checked={womenOnly} onChange={e => setWomenOnly(e.target.checked)} className="mt-1 accent-[#FF6B00]" />
              <span>
                <span className="block text-sm text-white font-medium">{t('publish.women_only')}</span>
                <span className="block text-[11px] text-[#6B7280]">{t('publish.women_only_hint')}</span>
              </span>
            </label>

            {/* Weekly repeat */}
            <div>
              <Label className="text-sm text-[#A0A0A0] mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FF6B00]" /> {t('publish.repeat')}
              </Label>
              <select value={repeatWeeks} onChange={e => setRepeatWeeks(e.target.value)} className="w-full bg-[#0F1115] border border-white/10 text-white rounded-xl h-11 px-3 text-sm outline-none">
                <option value="0">{t('publish.repeat_none')}</option>
                {[4, 8].map(n => <option key={n} value={n}>{t('publish.repeat_n', { n })}</option>)}
              </select>
              <p className="text-[11px] text-[#6B7280] mt-1">{t('publish.repeat_hint')}</p>
            </div>

            {staged && <p className="text-xs text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3">{t('publish.staged_note')}</p>}

            {/* Publish Button */}
            <Button type="submit" disabled={isPublishing} className="w-full bg-[#FF6B00] text-white hover:bg-[#E56000] rounded-xl h-13 text-base font-semibold disabled:opacity-50 mt-2 shadow-lg shadow-[#FF6B00]/20">
              {isPublishing ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Plus className="w-5 h-5 mr-2" /> {t('ui.publish_ride_4d05')}</>}
            </Button>

            <p className="text-center text-xs text-[#A0A0A0] mt-2">
              {t('publish.agree_prefix')} <span className="text-[#FF6B00]">{t('publish.terms_link')}</span>
            </p>
          </form>
        </motion.div>

        {/* Recent Published */}
        {recentTrips.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mt-8">
            <h2 className="text-lg font-bold text-white mb-4">{t('ui.recently_published_b30b')}</h2>
            <div className="space-y-3">
              {recentTrips.map((trip, idx) => (
                <motion.div
                  key={trip.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  onClick={() => navigate(`/trip/${trip.id}`)}
                  className="bg-[#1B1F27] rounded-2xl border border-white/5 p-4 flex items-center gap-4 cursor-pointer hover:border-[#FF6B00]/20 transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/10 flex items-center justify-center">
                    <CarFront className="w-5 h-5 text-[#FF6B00]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium truncate">{city(trip.from_location)} &rarr; {city(trip.to_location)}</p>
                    <p className="text-xs text-[#A0A0A0]">{trip.departure_date} &middot; {trip.departure_time}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#FF6B00]">{trip.price} {t('trip.price')}</p>
                  </div>
                </motion.div>
              ))}
            </div>
            <Button onClick={() => navigate('/driver')} variant="outline" className="w-full mt-4 border-[#FF6B00]/30 text-[#FF6B00] hover:bg-[#FF6B00]/10 rounded-xl">
              View All My Rides <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
