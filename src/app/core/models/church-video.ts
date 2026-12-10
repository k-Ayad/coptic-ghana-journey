import { Church, ChurchVideo } from './church.model';

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * The single way the UI reads a church's video. An invalid id behaves as "no
 * video" (logged in dev only, from a non-pure caller via the optional logger).
 */
export function videoOf(church: Pick<Church, 'id' | 'video'> | null | undefined, onInvalid?: (id: string) => void): ChurchVideo | null {
  const v = church?.video;
  if (!v) return null;
  if (!YOUTUBE_ID_RE.test(v.youtubeId)) {
    onInvalid?.(church!.id);
    return null;
  }
  return v;
}

/** 53 -> "0:53", 125 -> "2:05". Empty string when unknown. */
export function formatDuration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec) || sec < 0) return '';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const thumbnailUrl = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const shortsUrl = (id: string): string => `https://www.youtube.com/shorts/${id}`;
