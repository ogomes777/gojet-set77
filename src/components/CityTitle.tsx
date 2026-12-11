import Words from './Words';
export default function CityTitle({name}:{name:string}){
 const offset=name.trim().split(/\s+/).length;
 return <h1 tabIndex={-1} className="gj-react gj-city-title"><span className="gj-city-title__name"><Words>{name}</Words></span><em><Words offset={offset}>De JET.</Words></em></h1>;
}
