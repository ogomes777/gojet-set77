import { cookies } from 'next/headers';
import { configured,db,unseal,challengeDay,json } from '@/game/server';
import { RULESET } from '@/game/engine';
export const runtime='nodejs';
export async function GET(request:Request) {
  if(!configured())return json({available:false,entries:[]},503);
  try {
    const url=new URL(request.url),mode=url.searchParams.get('mode')==='daily'?'daily':'flow';
    const version=url.searchParams.get('version')==='1'?1:RULESET;
    const period=url.searchParams.get('period')==='week'?'week':'all';
    const day=challengeDay(),since=period==='week'?new Date(Date.now()-7*86400000).toISOString():'2000-01-01T00:00:00Z';
    let player='';try{player=unseal<{player:string}>((await cookies()).get('gj_flow_player')?.value||'').player;}catch{}
    const sql=db();
    const rows=await sql`WITH best AS (
      SELECT DISTINCT ON (player_id) player_id,name,rider,score,distance,coins,submitted_at
      FROM flow_runs WHERE submitted_at IS NOT NULL AND mode=${mode} AND ruleset=${version}
        AND submitted_at>=${since}::timestamptz AND (${mode}<>'daily' OR challenge_day=${day}::date)
      ORDER BY player_id,score DESC,submitted_at ASC
    ), ranked AS (SELECT *,row_number() OVER (ORDER BY score DESC,submitted_at ASC)::int AS rank FROM best)
    SELECT rank,name,rider,score,distance,coins,(player_id::text=${player}) AS me FROM ranked WHERE rank<=20 OR player_id::text=${player} ORDER BY rank`;
    return json({available:true,entries:rows,mode,period,day,version});
  }catch {return json({available:false,entries:[]},503);}
}
