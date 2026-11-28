/**
 * Kiểu dữ liệu dùng chung. Tệp này không phụ thuộc Three.js.
 * Quy tắc đầy đủ: docs/data-contract.md.
 * @typedef {{x:number,y:number,z:number}} Vec3
 * @typedef {'unburned'|'heating'|'flaming'|'smoldering'|'cooling'|'spent'} BurnPhase
 * @typedef {{id:number,u:number,v:number,heat:number,fuel:number,char:number,ash:number,
 * fireIntensity:number,smokeIntensity:number,glowIntensity:number,emberIntensity:number,
 * phase:BurnPhase}} CellSnapshot
 * @typedef {{id:string,length:number,width:number,topY:number,cols:number,rows:number}} SurfaceConfig
 * @typedef {{contractVersion:string,seed:number,revision:number,simTime:number,
 * surface:SurfaceConfig,cells:CellSnapshot[]}} SimulationSnapshot
 * @typedef {{cellId:number,position:Vec3,normal:Vec3,areaM2:number,fireIntensity:number,
 * smokeIntensity:number,glowIntensity:number,emberIntensity:number}} EffectSource
 * @typedef {{u:number,v:number,radius:number,power:number,duration:number}} IgnitionRequest
 * @typedef {{speed:number,angleDeg:number,gustStrength:number}} WindSettings
 * @typedef {{simTime:number,snapshot:SimulationSnapshot,sources:EffectSource[],
 * wind:{sample:(position:Vec3,simTime:number)=>Vec3}} StepContext
 */

export const BURN_PHASES = Object.freeze([
  'unburned', 'heating', 'flaming', 'smoldering', 'cooling', 'spent',
]);

export const INTENSITY_FIELDS = Object.freeze([
  'fireIntensity', 'smokeIntensity', 'glowIntensity', 'emberIntensity',
]);
