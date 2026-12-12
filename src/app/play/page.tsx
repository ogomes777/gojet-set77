import type { Metadata } from 'next';
import FlowGame from '@/components/game/FlowGame';
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@/styles/game.css';
export const metadata:Metadata={
  title:'GOJET FLOW — Entre no flow',
  description:'Um rolê infinito de patinete em uma cidade 3D. Colete moedas, escolha seu rider e dispute seu próximo recorde.',
  robots:{index:false,follow:false},
};
export default function Play(){return <FlowGame/>;}
