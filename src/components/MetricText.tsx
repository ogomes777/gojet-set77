'use client';
import {useEffect,useRef,useState} from 'react';
import {clamp,isReduced,ramp} from '@/experience/motion';
export default function MetricText({text}:{text:string}){
 const ref=useRef<HTMLSpanElement>(null),[f,setF]=useState(1);
 useEffect(()=>{let frame=0;const draw=()=>{frame=0;const r=ref.current?.getBoundingClientRect();if(!r)return;setF(isReduced()?1:ramp((innerHeight-r.top)/innerHeight,.05,.42));};const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};queue();addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',queue);removeEventListener('resize',queue);};},[]);
 return <span ref={ref} aria-label={text} style={{fontVariantNumeric:'tabular-nums'}}>{text.replace(/\d+(?:[.,]\d+)?/g,v=>{const sep=v.includes(',')?',':'.',parts=v.split(sep),n=Number(v.replace(',','.'));return Number.isFinite(n)?(n*clamp(f)).toFixed(parts[1]?.length||0).replace('.',sep):v;})}</span>;
}
