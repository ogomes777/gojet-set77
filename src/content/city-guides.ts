import catalog from './city-guides.json';
export interface CityMedia {kind:'image'|'video';src:string;alt:string;source:string;credit:string;width:number;height:number;originalUrl:string;sha256:string}
export interface CityGuide {summary:string;areas:string[];source:string;sourceUpdated:string;checkedAt:string;media:CityMedia[]}
export const CITY_GUIDES = catalog as Record<string,CityGuide>;
