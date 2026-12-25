/**
 * Dữ liệu chung, không phụ thuộc Three.js. Xem docs/data-contract.md v2.0.0.
 * @typedef {{x:number,y:number,z:number}} Vec3
 * @typedef {'unburned'|'heating'|'flaming'|'smoldering'|'cooling'|'spent'|'gone'} BurnPhase
 * @typedef {{id:number,u:number,v:number,heat:number,fuel:number,char:number,ash:number,
 * coverage:number,frontIntensity:number,fireIntensity:number,smokeIntensity:number,
 * glowIntensity:number,emberIntensity:number,phase:BurnPhase}} CellSnapshot
 * @typedef {{id:string,length:number,width:number,height:number,cols:number,rows:number}} SurfaceConfig
 * @typedef {{cols:number,rows:number,subdivision:number,data:Uint8Array}} FineMaskView
 * @typedef {{contractVersion:string,seed:number,revision:number,simTime:number,
 * surface:SurfaceConfig,cells:CellSnapshot[],fineMask?:FineMaskView}} SimulationSnapshot
 * @typedef {{cellId:number,position:Vec3,normal:Vec3,areaM2:number,coverage:number,
 * frontIntensity:number,fireIntensity:number,smokeIntensity:number,
 * glowIntensity:number,emberIntensity:number}} EffectSource
 * @typedef {{u:number,v:number,radius:number,power:number,duration:number}} IgnitionRequest
 * @typedef {{accepted:boolean,reason:'accepted'|'hole'|'no-fuel'}} IgnitionResult
 * @typedef {{speed:number,angleDeg:number,gustStrength:number}} WindSettings
 * @typedef {{toWorld:(u:number,v:number)=>Vec3,
 * sampleAtUV?:(u:number,v:number)=>{position:Vec3,normal:Vec3,present:boolean},
 * sampleEmission?:(cellId:number,random:()=>number)=>{position:Vec3,normal:Vec3}|null}} RuntimeSurface
 * @typedef {{simTime:number,snapshot:SimulationSnapshot,sources:EffectSource[],
 * wind:{sample:(position:Vec3,simTime:number)=>Vec3},surface?:RuntimeSurface}} StepContext
 */
export const BURN_PHASES = Object.freeze([
  'unburned', 'heating', 'flaming', 'smoldering', 'cooling', 'spent', 'gone',
]);
export const INTENSITY_FIELDS = Object.freeze([
  'fireIntensity', 'smokeIntensity', 'glowIntensity', 'emberIntensity',
]);
