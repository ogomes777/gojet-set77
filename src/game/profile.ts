import type { Look } from './riders';
import { defaultLook, OUTFITS, RIDERS, SKINS } from './riders';
import { RULESET } from './engine';
export interface PersonalRun { id: string; score: number; coins: number; distance: number; at: string; mode: string }
export interface Profile { name: string; look: Look; best: number; legacyBest?: number; wallet: number; runs: number; history: PersonalRun[] }
const KEY = 'gojet.flow.profile.v1';
export function loadProfile(): Profile {
  const base: Profile = { name: '', look: { ...defaultLook }, best: 0, wallet: 0, runs: 0, history: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const look: Look = {
      rider: RIDERS.some(x => x.id === raw.look?.rider) ? raw.look.rider : defaultLook.rider,
      color: OUTFITS.includes(raw.look?.color) ? raw.look.color : defaultLook.color,
      skin: SKINS.includes(raw.look?.skin) ? raw.look.skin : defaultLook.skin,
    };
    const current = raw.version === RULESET;
    return { ...base, name: typeof raw.name === 'string' ? raw.name.slice(0,18) : '',
      look, best: current ? Math.max(0, Number(raw.best) || 0) : 0,
      legacyBest: Math.max(0, Number(current ? raw.legacyBest : raw.best) || 0),
      wallet: Math.max(0, Number(raw.wallet) || 0),
      runs: Math.max(0, Number(raw.runs) || 0), history: Array.isArray(raw.history) ? raw.history.slice(0, 10) : [] };
  } catch { return base; }
}
export function saveProfile(profile: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...profile, version: RULESET })); } catch { /* Private mode may disable persistence. */ }
}
