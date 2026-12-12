import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { configured,db,seal,unseal,sameOrigin,ipHash,challengeDay,dailySeed,randomSeed,json,type Ticket } from '@/game/server';
import { RULESET } from '@/game/engine';
export const runtime='nodejs';
export async function POST(request:Request) {
  if(!configured())return json({error:'ranking_unavailable'},503);
  if(!sameOrigin(request))return json({error:'origin'},403);
  try {
    const body=await request.json();
    const version=body.version??1;
    if(version!==1&&version!==RULESET)return json({error:'version'},400);
    const mode=body.mode==='daily'?'daily':'flow',day=challengeDay(),hash=ipHash(request);
    const sql=db();
    const rate=await sql`SELECT count(*)::int AS n FROM flow_runs WHERE ip_hash=${hash} AND issued_at > now()-interval '1 hour'`;
    if(Number(rate[0].n)>=30)return json({error:'rate_limit'},429);
    const jar=await cookies();let player:string;
    try { const saved=unseal<{player:string}>(jar.get('gj_flow_player')?.value||'');if(!/^[0-9a-f-]{36}$/.test(saved.player))throw new Error();player=saved.player; }
    catch { player=randomUUID(); }
    const ticket:Ticket={id:randomUUID(),player,seed:mode==='daily'?dailySeed(day,version):randomSeed(),mode,day,issued:Date.now(),version};
    await sql`INSERT INTO flow_runs(id,player_id,seed,mode,challenge_day,ruleset,ip_hash) VALUES(${ticket.id},${player},${ticket.seed},${mode},${day},${version},${hash})`;
    jar.set('gj_flow_player',seal({player}),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/api/game',maxAge:31536000});
    return json({ticket:seal(ticket),seed:ticket.seed,id:ticket.id,mode,day,version});
  }catch { return json({error:'session_unavailable'},503); }
}
