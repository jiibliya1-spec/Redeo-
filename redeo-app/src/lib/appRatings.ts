import { supabase } from '@/lib/supabase';

export interface AppRatingSummary { avg: number; count: number; reviews: { name: string; stars: number; comment: string }[] }

export async function submitAppRating(userId: string, stars: number, comment: string): Promise<boolean> {
  const { error } = await supabase.from('app_ratings').upsert(
    { user_id: userId, stars, comment: comment.trim().slice(0, 500) || null, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' });
  return !error;
}

export async function fetchAppRatingSummary(): Promise<AppRatingSummary | null> {
  try {
    const { data, error } = await supabase.rpc('get_app_rating_summary');
    if (error || !data) return null;
    return data as AppRatingSummary;
  } catch { return null; }
}
