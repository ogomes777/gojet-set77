import 'server-only';
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { RULESET } from './engine';

export const configured = () => !!process.env.GAME_DATABASE_URL && !!process.env.GAME_SESSION_SECRET;
export const db = () => neon(process.env.GAME_DATABASE_URL!);
export function sign(value: string) { return createHmac('sha256',process.env.GAME_SESSION_SECRET!).update(value).digest('base64url'); }
export function seal(value: unknown) { const raw=Buffer.from(JSON.stringify(value)).toString('base64url');return raw+'.'+sign(raw); }
export function unseal<T>(token: string): T {
  if(typeof token!=='string'||token.length>2048)throw new Error('Invalid token');
  const [raw,signature,...extra]=token.split('.');
  if(!raw||!signature||extra.length)throw new Error('Invalid token');
  const expected=Buffer.from(sign(raw)),actual=Buffer.from(signature);
  if(expected.length!==actual.length||!timingSafeEqual(expected,actual))throw new Error('Invalid signature');
  return JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
}
export interface Ticket { id: string; player: string; seed: number; mode: 'flow'|'daily'; day: string; issued: number; version: number }
export const randomSeed = () => randomBytes(4).readUInt32LE(0);
export const challengeDay = () => new Date().toISOString().slice(0,10);
export const dailySeed = (day:string, version=RULESET) => createHash('sha256').update('GOJET-FLOW-'+version+'-'+day).digest().readUInt32LE(0);
export function sameOrigin(request:Request) {
  const origin=request.headers.get('origin');
  if(!origin)return false;
  try {
    const source=new URL(origin),url=new URL(request.url);
    const host=(request.headers.get('x-forwarded-host')||request.headers.get('host')||url.host).split(',')[0].trim();
    return ['https:','http:'].includes(source.protocol) && source.host===host;
  }catch{return false;}
}
export function ipHash(request:Request) {
  const address=request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'local';
  // No raw addresses enter the DB. Rotate the bucket daily.
  return createHmac('sha256',process.env.GAME_SESSION_SECRET!).update(challengeDay()+'|'+address).digest('hex');
}
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
