// Run against a running configured preview. Creates unsubmitted test sessions only.
import assert from 'node:assert/strict';
const root=(process.env.FLOW_TEST_URL||'http://localhost:3000').replace(/\/$/,'');
const post=async(path,body,origin=root,cookie='')=>{
 const r=await fetch(root+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
 return {r,data:await r.json()};
};
const board=await fetch(root+'/api/game/leaderboard');assert.equal(board.status,200);
const forbidden=await post('/api/game/session',{mode:'flow'},'https://invalid.example');assert.equal(forbidden.r.status,403);
const a=await post('/api/game/session',{mode:'daily'}),b=await post('/api/game/session',{mode:'daily'});
assert.equal(a.r.status,200);assert.equal(b.r.status,200);assert.equal(a.data.seed,b.data.seed);
assert.notEqual(a.data.ticket,b.data.ticket);
const cookie=a.r.headers.get('set-cookie')?.split(';')[0];
assert.ok(cookie);
const invalid=await post('/api/game/score',{ticket:a.data.ticket+'x',ticks:120,inputs:[],name:'QA',rider:'lia'},root,cookie);
assert.equal(invalid.r.status,400);
const unfinished=await post('/api/game/score',{ticket:a.data.ticket,ticks:120,inputs:[],name:'QA',rider:'lia'},root,cookie);
assert.equal(unfinished.r.status,400);
console.log('FLOW API: leaderboard, same daily seed, unique tickets, origin guard, forged and unfinished replay rejection passed.');
