import { cookies } from 'next/headers';
import { configured,db,unseal,sameOrigin,json,type Ticket } from '@/game/server';
import { replay,RULESET,MAX_TICKS,type Input } from '@/game/engine';
import { replay as replayV1 } from '@/game/engine-v1';
import { RIDERS } from '@/game/riders';
export const runtime='nodejs';
export const maxDuration=15;
export async function POST(request:Request) {
  if(!configured())return json({error:'ranking_unavailable'},503);
  if(!sameOrigin(request))return json({error:'origin'},403);
  // Bound memory before JSON parsing; never trust a declared score.
  const length=Number(request.headers.get('content-length')||0);
  if(length>700000)return json({error:'payload'},413);
  try {
    const raw=await request.text();if(raw.length>700000)return json({error:'payload'},413);
    const body=JSON.parse(raw),ticket=unseal<Ticket>(body.ticket);
    const jar=await cookies(),player=unseal<{player:string}>(jar.get('gj_flow_player')?.value||'');
    const ticks=body.ticks as number,inputs=body.inputs as Input[];
    if((ticket.version!==1&&ticket.version!==RULESET)||ticket.player!==player.player)return json({error:'session'},403);
    const age=Date.now()-ticket.issued;
    if(age<0||age>3*60*60*1000||!Number.isInteger(ticks)||ticks<120||ticks>MAX_TICKS||ticks/60>age/1000+3)return json({error:'duration'},400);
    if(!Array.isArray(inputs))return json({error:'inputs'},400);
    const name=typeof body.name==='string'?body.name.normalize('NFKC').trim():'';
    if(!/^[\p{L}\p{N} _.-]{2,18}$/u.test(name)||!RIDERS.some(r=>r.id===body.rider))return json({error:'profile'},400);
    const verify=ticket.version===1?replayV1:replay;
    const state=verify(ticket.seed,inputs,ticks);
    if(!state.over)return json({error:'unfinished'},400);
    const sql=db();
    const result=await sql`UPDATE flow_runs SET submitted_at=now(),name=${name},rider=${body.rider},score=${state.score},distance=${Math.floor(state.distance)},coins=${state.coins},ticks=${ticks}
      WHERE id=${ticket.id} AND player_id=${ticket.player} AND seed=${ticket.seed} AND ruleset=${ticket.version} AND submitted_at IS NULL RETURNING score`;
    if(!result.length)return json({error:'already_submitted'},409);
    return json({accepted:true,score:state.score,distance:Math.floor(state.distance),coins:state.coins});
  }catch { return json({error:'invalid_run'},400); }
}
