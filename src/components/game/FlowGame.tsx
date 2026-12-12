'use client';
import { useEffect,useRef,useState } from 'react';
import Link from 'next/link';
import { FlowEngine,DT,RULESET,type Action,type State } from '@/game/engine';
import { RIDERS,OUTFITS,SKINS,type Look } from '@/game/riders';
import { loadProfile,saveProfile,type Profile } from '@/game/profile';
import { gameCopy } from '@/game/copy';
import { initPrefs,useLang } from '@/i18n';
import type { FlowScene } from '@/game/scene';

type Phase='loading'|'lobby'|'playing'|'paused'|'result'|'error';
type Mode='flow'|'daily';
type Session={ticket:string;seed:number;id:string;mode:Mode;day:string;version:number};
type Entry={rank:number;name:string;rider:string;score:number;distance:number;coins:number;me:boolean};
const initialProfile:Profile={name:'',look:{rider:'lia',color:'#b5f36b',skin:'#b87950'},best:0,wallet:0,runs:0,history:[]};
const number=(n:number)=>Math.floor(n).toLocaleString('pt-BR');
const glyph:Record<Action,string>={left:'←',right:'→',jump:'↑',duck:'↓'};

export default function FlowGame(){
  const lang=useLang(),m=gameCopy(lang);
  const [phase,setPhase]=useState<Phase>('loading'),phaseRef=useRef<Phase>('loading');
  const [profile,setProfile]=useState<Profile>(initialProfile),profileRef=useRef(profile);
  const [mode,setMode]=useState<Mode>('flow'),[tab,setTab]=useState<'ride'|'rank'>('ride');
  const [initialEngine]=useState(()=>new FlowEngine(777));
  const [hud,setHud]=useState<State>(()=>({...initialEngine.state}));
  const [error,setError]=useState(''),[rankStatus,setRankStatus]=useState<'loading'|'ready'|'offline'>('loading');
  const [entries,setEntries]=useState<Entry[]>([]),[period,setPeriod]=useState<'all'|'week'>('all');
  const [rankVersion,setRankVersion]=useState(RULESET),rankRequest=useRef(0);
  const [ranked,setRanked]=useState(false),[starting,setStarting]=useState(false);
  const [publish,setPublish]=useState<'idle'|'sending'|'accepted'|'failed'>('idle');
  const [shareText,setShareText]=useState(''),[newBest,setNewBest]=useState(false);
  const [muted,setMuted]=useState(true),[light,setLight]=useState(false),[help,setHelp]=useState(false);
  const sceneHost=useRef<HTMLDivElement>(null),sceneRef=useRef<FlowScene|null>(null);
  const engine=useRef(initialEngine),session=useRef<Session|null>(null);
  const pointer=useRef<{x:number;y:number;id:number}|null>(null);
  const raf=useRef(0),mutedRef=useRef(true),audio=useRef<AudioContext|null>(null);
  const finishRef=useRef<()=>void>(()=>{}),lookRef=useRef<Look>(profile.look);
  const scorePayload=useRef<Record<string,unknown>|null>(null);
  const modeRef=useRef(mode),mRef=useRef(m);
  profileRef.current=profile;lookRef.current=profile.look;mutedRef.current=muted;modeRef.current=mode;mRef.current=m;
  const transition=(next:Phase)=>{phaseRef.current=next;setPhase(next);};
  const writeProfile=(next:Profile)=>{profileRef.current=next;lookRef.current=next.look;setProfile(next);saveProfile(next);};
  const sound=(kind:string)=>{
    if(mutedRef.current||!audio.current)return;
    const a=audio.current;if(a.state==='suspended')void a.resume();
    const o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);
    const freq=kind==='hit'?95:kind==='coin'?780:kind==='nitro'?245:kind==='lift'?370:kind==='duck'?140:kind==='jump'?280:1120;
    o.type=['hit','nitro','duck'].includes(kind)?'triangle':'sine';o.frequency.setValueAtTime(freq,a.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq*(['hit','duck'].includes(kind)?.51:kind==='nitro'?2.8:1.45),a.currentTime+.09);
    g.gain.setValueAtTime(kind==='jump'||kind==='duck'?.021:.035,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.12);
    o.start();o.stop(a.currentTime+.13);
  };
  const getRanking=async(selectedMode:Mode=modeRef.current,selectedPeriod=period,selectedVersion=rankVersion)=>{
    const id=++rankRequest.current;
    setRankStatus('loading');
    try{
      const r=await fetch('/api/game/leaderboard?mode='+selectedMode+'&period='+selectedPeriod+'&version='+selectedVersion,{cache:'no-store'});
      const data=await r.json();if(!r.ok||!data.available)throw new Error();
      if(id!==rankRequest.current)return;
      setEntries(data.entries);setRankStatus('ready');
    }catch{if(id===rankRequest.current){setRankStatus('offline');setEntries([]);}}
  };
  const submit=async()=>{
    if(!scorePayload.current)return;
    setPublish('sending');
    try{
      const r=await fetch('/api/game/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(scorePayload.current)});
      if(!r.ok&&r.status!==409)throw new Error();setPublish('accepted');void getRanking();
    }catch{setPublish('failed');}
  };
  finishRef.current=()=>{
    const s=engine.current.state,p=profileRef.current,id=session.current?.id||crypto.randomUUID();
    const next:Profile={...p,best:Math.max(p.best,s.score),wallet:p.wallet+s.coins,runs:p.runs+1,
      history:[{id,score:s.score,coins:s.coins,distance:Math.floor(s.distance),at:new Date().toISOString(),mode:modeRef.current},...p.history].slice(0,10)};
    writeProfile(next);setNewBest(s.score>p.best);setHud({...s});
    transition('result');
    if(session.current){
      scorePayload.current={ticket:session.current.ticket,ticks:s.tick,inputs:engine.current.inputs,name:p.name.trim(),rider:p.look.rider};
      void submit();
    }
  };
  useEffect(()=>{
    initPrefs();const saved=loadProfile();setProfile(saved);profileRef.current=saved;lookRef.current=saved.look;
    let cancelled=false,scene:FlowScene|undefined,last=0,acc=0,hudTimer=0,renderTimer=0;
    const boot=async()=>{
      try{
        const {FlowScene:Scene}=await import('@/game/scene');if(cancelled||!sceneHost.current)return;
        scene=new Scene(sceneHost.current,light||matchMedia('(prefers-reduced-motion: reduce)').matches);
        sceneRef.current=scene;scene.onLoss=()=>{cancelAnimationFrame(raf.current);transition('error');};
        await scene.ready;if(cancelled)return;transition('lobby');
        const frame=(now:number)=>{
          if(cancelled)return;
          const delta=last?Math.min((now-last)/1000,.1):0;last=now;
          const playing=phaseRef.current==='playing';
          if(playing){
            acc+=delta;
            while(acc>=DT){
              engine.current.step();acc-=DT;
              for(const event of engine.current.events)if(event.type!=='clear'&&event.type!=='end')sound(event.type);
              if(engine.current.state.over){acc=0;finishRef.current();break;}
            }
            hudTimer+=delta;if(hudTimer>.09){setHud({...engine.current.state});hudTimer=0;}
          }else acc=0;
          renderTimer+=delta;
          if(renderTimer>=(playing?1/60:1/24)){scene!.update(engine.current,lookRef.current,renderTimer,!playing);renderTimer=0;}
          raf.current=requestAnimationFrame(frame);
        };
        raf.current=requestAnimationFrame(frame);
      }catch{if(!cancelled)transition('error');}
    };
    transition('loading');void boot();
    const pause=()=>{if(phaseRef.current==='playing')transition('paused');};
    const visibility=()=>{if(document.hidden)pause();};
    document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',pause);
    return()=>{cancelled=true;cancelAnimationFrame(raf.current);scene?.dispose();sceneRef.current=null;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',pause);};
  // The renderer is recreated only for an explicit quality change.
  },[light]);
  useEffect(()=>{void getRanking(mode,period,rankVersion);},[mode,period,rankVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    const keys:Record<string,Action>={ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right',ArrowUp:'jump',w:'jump',W:'jump',' ':'jump',ArrowDown:'duck',s:'duck',S:'duck'};
    const key=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement)?.matches('input,textarea,select'))return;
      if((e.key==='p'||e.key==='P'||e.key==='Escape')&&['playing','paused'].includes(phaseRef.current)){
        e.preventDefault();if(!e.repeat)transition(phaseRef.current==='playing'?'paused':'playing');return;
      }
      if(phaseRef.current!=='playing'||!keys[e.key])return;
      e.preventDefault();if(!e.repeat)engine.current.dispatch(keys[e.key]);
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);
  useEffect(()=>()=>{void audio.current?.close();},[]);
  const start=async()=>{
    if(starting)return;
    if(!/^[\p{L}\p{N} _.-]{2,18}$/u.test(profile.name.trim())){setError(m.nameError);return;}
    setError('');setStarting(true);setPublish('idle');setShareText('');scorePayload.current=null;
    if(!muted&&!audio.current){try{audio.current=new AudioContext();}catch{}}
    try{
      const r=await fetch('/api/game/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,version:RULESET}),signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw new Error();const data:Session=await r.json();
      if(data.version!==RULESET)throw new Error('Game version mismatch');
      session.current=data;engine.current=new FlowEngine(data.seed);setRanked(true);
    }catch{
      session.current=null;
      let seed=crypto.getRandomValues(new Uint32Array(1))[0];
      if(mode==='daily'){seed=0;for(const ch of new Date().toISOString().slice(0,10))seed=Math.imul(seed,31)+ch.charCodeAt(0)|0;}
      engine.current=new FlowEngine(seed);setRanked(false);
    }
    setHud({...engine.current.state});setStarting(false);setHelp(false);transition('playing');
  };
  const action=(a:Action)=>{if(phaseRef.current==='playing')engine.current.dispatch(a);};
  const swipe=(e:React.PointerEvent<HTMLDivElement>)=>{
    const p=pointer.current;
    if(!p||p.id!==e.pointerId)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))<(e.pointerType==='touch'?19:24))return;
    pointer.current=null;
    action(Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'jump':'duck');
  };
  const share=async()=>{
    const s=engine.current.state;
    const text='GOJET FLOW · '+number(s.score)+' pts · '+number(s.distance)+' m · '+s.coins+' moedas. Bora superar meu rolê?';
    try{
      if(navigator.share)await navigator.share({title:'GOJET FLOW',text,url:location.origin+'/play'});
      else{await navigator.clipboard.writeText(text+' '+location.origin+'/play');setShareText(m.copied);}
    }catch{setShareText(text);}
  };
  const goLobby=()=>{session.current=null;engine.current=new FlowEngine(777);setHud({...engine.current.state});transition('lobby');setPublish('idle');};
  const outfit=(look:Look)=>writeProfile({...profileRef.current,look});
  const active=phase==='playing'||phase==='paused';
  const achievements=[hud.distance>=100?m.first:null,hud.coins>=50?m.collector:null,hud.distance>=250&&hud.hits===0?m.clean:null,hud.distance>=1000?m.kilometre:null].filter(Boolean);
  return <main className="flow-game" data-phase={phase} data-boost={active&&hud.nitro>0} data-flight={active&&hud.flight>0} data-drone-close={active&&hud.pressure>.79}>
    <div ref={sceneHost} className="flow-game__scene" onPointerDown={e=>{
      if(phaseRef.current!=='playing'||!e.isPrimary)return;
      pointer.current={x:e.clientX,y:e.clientY,id:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);
    }} onPointerMove={swipe} onPointerUp={e=>{swipe(e);pointer.current=null;}} onPointerCancel={()=>{pointer.current=null;}}/>
    {active&&<div className="flow-speed-vignette" aria-hidden="true"/>}
    <header className="flow-game__header">
      <Link href="/#entre-no-flow" className="flow-game__brand" aria-label={m.back}>GO<span>JET</span><b>FLOW</b></Link>
      <div className="flow-game__header-actions">
        {active&&<span className={'flow-status '+(!ranked?'flow-status--local':'')}>{ranked?m.online:m.offline}</span>}
        <button type="button" className="flow-icon" aria-label={muted?m.soundOff:m.soundOn} aria-pressed={!muted} onClick={()=>{
          if(muted&&!audio.current){try{audio.current=new AudioContext();}catch{}}
          setMuted(!muted);
        }}>{muted?'♪̸':'♪'}</button>
        {active&&<button type="button" className="flow-icon" aria-label={phase==='paused'?m.resume:m.pause} onClick={()=>transition(phase==='playing'?'paused':'playing')}>{phase==='paused'?'▶':'Ⅱ'}</button>}
      </div>
    </header>
    {active&&<div className="flow-hud">
      <div className="flow-hud__score"><small>{m.score}</small><strong>{number(hud.score)}</strong><span>{number(hud.distance)} m <i/> ◈ {hud.coins}</span></div>
      <div className="flow-hud__meters">
        <div className="flow-meter"><label>{m.battery}<b>{Math.ceil(hud.battery)}%</b></label><meter min="0" max="100" value={hud.battery}/></div>
        <div className="flow-meter flow-meter--static" data-danger={hud.pressure>.7}><label>{m.static}<b>{Math.round(hud.pressure*100)}%</b></label><meter min="0" max="1" value={hud.pressure}/></div>
      </div>
      <span className="flow-district">{m.level} {hud.level.toString().padStart(2,'0')}<b>{(hud.speed*3.6).toFixed(0)} <small>km/h</small></b></span>
      {(hud.magnet>0||hud.nitro>0||hud.flight>0||hud.guard)&&<div className="flow-powers" aria-label={m.power}>
        {hud.nitro>0&&<span data-power="nitro">{m.nitro} <b>{Math.ceil(hud.nitro)}s</b></span>}
        {hud.flight>0&&<span data-power="flight">{m.flight} <b>{Math.ceil(hud.flight)}s</b></span>}
        {hud.magnet>0&&<span data-power="magnet">{m.magnet} <b>{Math.ceil(hud.magnet)}s</b></span>}
        {hud.guard&&<span data-power="guard">{m.guard}</span>}
      </div>}
    </div>}
    {phase==='playing'&&<>
      {hud.distance<32&&<p className="flow-tutorial">{m.tutorial}</p>}
      <div className="flow-controls" aria-label={m.help}>{(['left','duck','jump','right'] as Action[]).map(a=><button key={a} type="button" aria-label={m[a]} onPointerDown={e=>{e.preventDefault();action(a);}} onClick={e=>{if(e.detail===0)action(a);}}><b>{glyph[a]}</b><span>{m[a]}</span></button>)}</div>
      <small className="flow-virtual">{m.virtual}</small>
    </>}
    {(phase==='loading'||phase==='error')&&<section className="flow-cover flow-cover--loading" role="status"><span className="flow-eyebrow">GOJET FLOW</span><h1>{phase==='loading'?m.loading:m.webgl}</h1>{phase==='error'&&<button type="button" className="flow-button" onClick={()=>location.reload()}>{m.reload}</button>}<Link href="/#entre-no-flow">{m.back}</Link></section>}
    {phase==='lobby'&&<section className="flow-lobby">
      <div className="flow-lobby__intro"><span className="flow-eyebrow">GOJET FLOW / 01</span><h1>{m.title}</h1><p>{m.intro}</p>
        <div className="flow-lobby__stats"><span><small>{m.personal}</small><b>{number(profile.best)}</b>{!!profile.legacyBest&&<small>{m.legacy} · {number(profile.legacyBest)}</small>}</span><span><small>{m.wallet}</small><b>◈ {number(profile.wallet)}</b></span><span><small>{m.runs}</small><b>{profile.runs}</b></span></div>
        <div className="flow-callout"><i aria-hidden="true">↗</i><p>{m.noInstall}<small>{m.localNote}</small></p></div>
        <Link href="/#entre-no-flow" className="flow-back">← {m.back}</Link>
      </div>
      <div className="flow-panel">
        <div className="flow-tabs"><button type="button" aria-pressed={tab==='ride'} onClick={()=>setTab('ride')}>{m.play}</button><button type="button" aria-pressed={tab==='rank'} onClick={()=>setTab('rank')}>{m.ranking} ↗</button></div>
        {tab==='ride'?<>
          <label className="flow-name">{m.nickname}<input maxLength={18} autoComplete="nickname" value={profile.name} onChange={e=>writeProfile({...profile,name:e.target.value})} placeholder="Rider77" aria-describedby="flow-name-hint" aria-invalid={!!error}/><small id="flow-name-hint">{m.nameHint}</small></label>
          {error&&<p className="flow-error" role="alert">{error}</p>}
          <div className="flow-riders" role="group" aria-label={m.rider}>{RIDERS.map(r=><button key={r.id} type="button" aria-pressed={profile.look.rider===r.id} onClick={()=>outfit({rider:r.id,color:r.color,skin:r.skin})}><span className="flow-avatar" style={{'--rider-color':r.color,'--rider-skin':r.skin} as React.CSSProperties}><i/><b/></span><strong>{r.name}</strong><small>{r.id.toUpperCase()}</small></button>)}</div>
          <small className="flow-original">{m.original}</small>
          <div className="flow-custom">
            <div role="group" aria-label={m.outfit}><small>{m.outfit}</small><div>{OUTFITS.map((color,i)=><button key={color} type="button" className="flow-swatch" aria-label={m.outfit+' '+(i+1)} aria-pressed={profile.look.color===color} style={{backgroundColor:color}} onClick={()=>outfit({...profile.look,color})}/>)}</div></div>
            <div role="group" aria-label={m.skin}><small>{m.skin}</small><div>{SKINS.map((skin,i)=><button key={skin} type="button" className="flow-swatch" aria-label={m.skin+' '+(i+1)} aria-pressed={profile.look.skin===skin} style={{backgroundColor:skin}} onClick={()=>outfit({...profile.look,skin})}/>)}</div></div>
          </div>
          <div className="flow-modes" role="group" aria-label="Modo"><button type="button" aria-pressed={mode==='flow'} onClick={()=>setMode('flow')}>∞ {m.flow}</button><button type="button" aria-pressed={mode==='daily'} onClick={()=>setMode('daily')}>◷ {m.daily}</button></div>
          {mode==='daily'&&<p className="flow-note">{m.dailyHint}</p>}
          <button type="button" className="flow-button" onClick={()=>void start()} disabled={starting}>{starting?m.starting:m.start} <span>↗</span></button>
          <p className="flow-quick-controls">← → {m.left} / {m.right} <span>·</span> ↑ {m.jump} <span>·</span> ↓ {m.duck}</p>
          <div className="flow-settings"><button type="button" aria-expanded={help} onClick={()=>setHelp(!help)}>ⓘ {m.help}</button><label><input type="checkbox" checked={light} onChange={e=>setLight(e.target.checked)}/>{m.quality}</label></div>
          {help&&<div className="flow-help"><p>{m.controls}</p><p>{m.keyboard}</p><p>{m.rules}</p><p>{lang==='pt'?'Cada sessão ranqueada dura até 20 minutos.':'Ranked sessions last up to 20 minutes.'}</p></div>}
          <p className="flow-note flow-note--reward">{m.reward}</p>
        </>:<div className="flow-ranking">
          <div className="flow-ranking__filter"><button type="button" aria-pressed={rankVersion===RULESET} onClick={()=>setRankVersion(RULESET)}>{m.urban}</button><button type="button" aria-pressed={rankVersion===1} onClick={()=>setRankVersion(1)}>{m.legacy}</button></div>
          <div className="flow-modes"><button type="button" aria-pressed={mode==='flow'} onClick={()=>setMode('flow')}>{m.flow}</button><button type="button" aria-pressed={mode==='daily'} onClick={()=>setMode('daily')}>{m.daily}</button></div>
          {mode==='flow'&&<div className="flow-ranking__filter"><button type="button" aria-pressed={period==='all'} onClick={()=>setPeriod('all')}>{m.all}</button><button type="button" aria-pressed={period==='week'} onClick={()=>setPeriod('week')}>{m.week}</button></div>}
          {rankStatus==='loading'?<p role="status">…</p>:rankStatus==='offline'?<p role="status">{m.unavailable}</p>:entries.length===0?<p>{m.empty}</p>:<table><thead><tr><th>#</th><th>Rider</th><th>{m.score}</th></tr></thead><tbody>{entries.map(e=><tr key={e.rank} data-me={e.me}><td>{String(e.rank).padStart(2,'0')}</td><td>{e.name}{e.me?' · ★':''}<small>{number(e.distance)} m</small></td><td>{number(e.score)}</td></tr>)}</tbody></table>}
          <button type="button" className="flow-button" onClick={()=>setTab('ride')}>{m.play} ↗</button>
        </div>}
      </div>
      <small className="flow-lobby__credit">{m.season}</small>
    </section>}
    {phase==='paused'&&<section className="flow-cover"><div className="flow-modal"><span className="flow-eyebrow">GOJET FLOW / PAUSE</span><h2>{m.paused}</h2><p>{m.pauseHint}</p><button type="button" className="flow-button" autoFocus onClick={()=>transition('playing')}>{m.resume} ▶</button><button type="button" className="flow-text-button" onClick={goLobby}>{m.lobby}</button><details><summary>{m.help}</summary><p>{m.controls}</p><p>{m.keyboard}</p><p>{m.rules}</p></details></div></section>}
    {phase==='result'&&<section className="flow-cover"><div className="flow-modal flow-modal--result">
      <span className="flow-eyebrow">GOJET FLOW / {mode==='daily'?m.daily:m.flow}</span><h2>{m.result}</h2>
      <p>{hud.reason==='static'?m.caught:hud.reason==='battery'?m.emptyBattery:m.complete}</p>
      {newBest&&<span className="flow-best">↗ {m.best}</span>}
      <strong className="flow-result-score">{number(hud.score)}<small>{m.score}</small></strong>
      <dl className="flow-result-grid"><div><dt>{m.distance}</dt><dd>{number(hud.distance)} m</dd></div><div><dt>{m.coins}</dt><dd>◈ {hud.coins}</dd></div><div><dt>{m.hits}</dt><dd>{hud.hits}</dd></div><div><dt>{m.streak}</dt><dd>{hud.bestStreak}</dd></div></dl>
      {achievements.length>0&&<div className="flow-achievements" aria-label={m.missions}>{achievements.map(a=><span key={a}>✦ {a}</span>)}</div>}
      <p className="flow-publish" role="status">{ranked?publish==='sending'?m.sending:publish==='accepted'?m.accepted:publish==='failed'?m.failed:'':m.offline}</p>
      {publish==='failed'&&<button type="button" className="flow-text-button" onClick={()=>void submit()}>{m.retry}</button>}
      <button type="button" className="flow-button" disabled={starting} onClick={()=>void start()}>{starting?m.starting:m.again} ↗</button>
      <div className="flow-result-actions"><button type="button" onClick={()=>void share()}>{m.share} ↗</button><button type="button" onClick={goLobby}>{m.lobby}</button></div>
      {shareText&&<p className="flow-note" role="status">{shareText}</p>}
    </div></section>}
  </main>;
}
