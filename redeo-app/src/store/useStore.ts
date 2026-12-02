import { create } from 'zustand';
import { resolveAvatar } from '@/lib/utils';
import { persist } from 'zustand/middleware';
import type { User, Trip, Booking, SearchFilters } from '@/types';
import { supabase } from '@/lib/supabase';

/** First-visit language: follow the device (fr/en), otherwise Arabic (Morocco default).
 *  A language the user has already chosen is restored from persisted storage and wins. */
function detectInitialLanguage(): 'en' | 'fr' | 'ar' {
  try {
    const l = (navigator.language || '').toLowerCase();
    if (l.startsWith('fr')) return 'fr';
    if (l.startsWith('en')) return 'en';
  } catch { /* ignore */ }
  return 'ar';
}


import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
export type AppMode = 'passenger' | 'driver';

interface AppState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  mode: AppMode;
  selectedTrip: Trip | null;
  searchFilters: SearchFilters;
  language: 'en' | 'fr' | 'ar';
  theme: 'dark' | 'light';
  bookings: Booking[];
  unreadCount: number;

  setUser: (user: User | null) => void;
  setIsLoading: (val: boolean) => void;
  setMode: (mode: AppMode) => void;
  setSelectedTrip: (trip: Trip | null) => void;
  setSearchFilters: (filters: SearchFilters) => void;
  setLanguage: (lang: 'en' | 'fr' | 'ar') => void;
  setTheme: (theme: 'dark' | 'light') => void;
  addBooking: (booking: Booking) => void;
  setUnreadCount: (count: number) => void;
  incrementUnread: () => void;
  clearUnread: () => void;

  initAuth: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signUp: (email: string, password: string, name: string, phone: string, role: string, captchaToken?: string) => Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }>;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
}

/** Admin role is stored in public.profiles.role and enforced by RLS in the database.
 *  Client-side checks are only for UI; user metadata can never grant admin. */
function safeRole(role: unknown): 'passenger' | 'driver' {
  return role === 'driver' ? 'driver' : 'passenger';
}

async function fetchProfile(userId: string, accessToken?: string): Promise<Partial<User> | null> {
  try {
    let jwt = accessToken || '';
    if (!jwt) {
      const { data: sessionData } = await supabase.auth.getSession();
      jwt = sessionData.session?.access_token || '';
    }
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?select=*&id=eq.${userId}&limit=1`,
      { headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${jwt}` } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.[0] || null;
  } catch { return null; }
}

const USER_CACHE_KEY = 'wansniauto-user-cache';
function readUserCache(userId: string): User | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as User;
    return u && u.id === userId ? u : null;
  } catch { return null; }
}
function writeUserCache(user: User | null) {
  try {
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_CACHE_KEY);
  } catch { /* ignore */ }
}

function buildUser(sessionUser: any, profileData: Partial<User> | null): User {
  const email = sessionUser.email || '';
  return {
    id: sessionUser.id,
    name: profileData?.name || sessionUser.user_metadata?.name || email.split('@')[0] || 'User',
    email,
    phone: profileData?.phone || sessionUser.user_metadata?.phone || '',
    role: profileData?.role === 'admin' ? 'admin' : safeRole(profileData?.role ?? sessionUser.user_metadata?.role),
    is_verified: profileData?.is_verified === true,
    verification_status: (profileData?.verification_status as any) || 'unverified',
    passenger_verified: (profileData as any)?.passenger_verified === true,
    passenger_verification_status: (profileData as any)?.passenger_verification_status || 'unverified',
    rating: profileData?.rating ?? null,
    rating_count: (profileData as any)?.rating_count ?? 0,
    trips_count: profileData?.trips_count || 0,
    avatar: resolveAvatar(profileData?.avatar, sessionUser.id),
    bio: profileData?.bio || '',
  };
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: true,
      mode: 'passenger',
      selectedTrip: null,
      searchFilters: { from: '', to: '', date: '', passengers: 1 },
      language: detectInitialLanguage(),
      theme: 'dark',
      bookings: [],
      unreadCount: 0,

      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setIsLoading: (isLoading) => set({ isLoading }),
      setMode: (mode) => set({ mode }),
      setSelectedTrip: (selectedTrip) => set({ selectedTrip }),
      setSearchFilters: (searchFilters) => set({ searchFilters }),
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
      addBooking: (booking) => set((s) => ({ bookings: [booking, ...s.bookings] })),
      setUnreadCount: (unreadCount) => set({ unreadCount }),
      incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),
      clearUnread: () => set({ unreadCount: 0 }),

      initAuth: async () => {
        try {
          // getSession reads local storage (no network unless the token must be refreshed)
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.user) {
            writeUserCache(null);
            set({ isLoading: false });
            return;
          }
          const cached = readUserCache(session.user.id);
          if (!cached) {
            // First launch on this device: wait once so role (admin/driver) is correct
            const fresh = await fetchProfile(session.user.id, session.access_token);
            const user = buildUser(session.user, fresh);
            set({ user, isAuthenticated: true, isLoading: false });
            if (fresh) writeUserCache(user);
            return;
          }
          // Returning user: paint instantly from the cached profile, refresh in the background
          set({ user: cached, isAuthenticated: true, isLoading: false });
          fetchProfile(session.user.id, session.access_token).then((fresh) => {
            if (!fresh) return;
            const merged = buildUser(session.user, fresh);
            if (get().user?.id === merged.id) {
              set({ user: merged });
              writeUserCache(merged);
            }
          });
        } catch {
          set({ isLoading: false });
        }
      },

      refreshProfile: async () => {
        const { user: currentUser } = get();
        if (!currentUser?.id) return;
        const freshProfile = await fetchProfile(currentUser.id);
        if (freshProfile) {
          const merged = {
              ...currentUser,
              is_verified: freshProfile.is_verified === true,
              verification_status: (freshProfile.verification_status as any) || 'unverified',
              role: freshProfile.role === 'admin' ? 'admin' : ((freshProfile.role as any) || (currentUser.role === 'admin' ? 'passenger' : currentUser.role)),
              name: freshProfile.name || currentUser.name,
              avatar: freshProfile.avatar || currentUser.avatar,
              phone: freshProfile.phone || currentUser.phone,
              bio: freshProfile.bio || currentUser.bio,
              rating: freshProfile.rating ?? null,
              rating_count: (freshProfile as any).rating_count ?? 0,
              trips_count: freshProfile.trips_count || currentUser.trips_count,
          } as User;
          set({ user: merged });
          writeUserCache(merged);
        }
      },

      signUp: async (email, password, name, phone, role, captchaToken) => {
        if (role === 'admin') {
          return { success: false, error: 'Admin registration is not allowed' };
        }
        try {
          const { data: authData, error: authError } = await supabase.auth.signUp({
            email, password,
            options: {
              data: { name, phone, role },
              // Supabase will redirect here after email confirmation
              emailRedirectTo: window.location.origin + '/dashboard',
              ...(captchaToken ? { captchaToken } : {}),
            },
          });
          if (authError) return { success: false, error: authError.message };
          if (!authData.user) return { success: false, error: 'Registration failed' };

          // Profile auto-created by trigger — update extra fields
          await supabase
            .from('profiles')
            .update({ name, phone, role, is_verified: false, verification_status: 'unverified' })
            .eq('id', authData.user.id);

          // If Supabase returned a session immediately → email confirmation is disabled
          if (authData.session) {
            const user = buildUser(authData.user, { name, email, phone, role: role as any, is_verified: false, verification_status: 'unverified' as any });
            const initialMode = role === 'driver' ? 'driver' : 'passenger';
            set({ user, isAuthenticated: true, mode: initialMode });
            return { success: true, needsConfirmation: false };
          }

          // No session → confirmation email was sent, user must verify first
          return { success: true, needsConfirmation: true };
        } catch (err: any) {
          return { success: false, error: err.message || 'Registration failed' };
        }
      },

      signIn: async (email, password, captchaToken) => {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password, ...(captchaToken ? { options: { captchaToken } } : {}) });
          if (error) return { success: false, error: error.message };
          const freshProfile = await fetchProfile(data.user.id, data.session?.access_token);
          const user = buildUser(data.user, freshProfile);
            // Set mode based on actual role (driver → driver mode, others → passenger)
            const initialMode = (freshProfile?.role === 'driver' || data.user.user_metadata?.role === 'driver') ? 'driver' : 'passenger';
          set({ user, isAuthenticated: true, mode: initialMode });
          writeUserCache(user);
          return { success: true };
        } catch (err: any) {
          return { success: false, error: err.message || 'Login failed' };
        }
      },

      signOut: async () => {
        const { user } = get();
        // 1) Update the UI immediately so logout never feels stuck
        set({ user: null, isAuthenticated: false, selectedTrip: null, mode: 'passenger', unreadCount: 0, bookings: [] });
        writeUserCache(null);
        // 2) Clear user-specific caches (keep language/theme preferences)
        try {
          localStorage.removeItem('wansniauto_bookings');
          localStorage.removeItem('wansniauto_notifications');
          if (user?.id) localStorage.removeItem(`wansniauto_notifications_${user.id}`);
        } catch { /* ignore */ }
        // 3) End the Supabase session without ever blocking on the network
        try {
          await Promise.race([
            supabase.auth.signOut(),
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        } catch { /* ignore */ }
        // 4) Make sure no stale session token survives (otherwise the app logs back in)
        try {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          Object.keys(localStorage)
            .filter((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
            .forEach((k) => localStorage.removeItem(k));
        } catch { /* ignore */ }
      },
    }),
    {
      name: 'wansniauto-storage',
      partialize: (state) => ({ language: state.language, mode: state.mode, theme: state.theme }),
    }
  )
);
