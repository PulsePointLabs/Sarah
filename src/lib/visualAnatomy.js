// Stable identities keep each anatomical area together across events/cameras.
export const VISUAL_AREAS=[
 {key:'scrotum',label:'Scrotum',region:'Scrotum',color:'#c4b5fd',aspects:['Appearance','Color','Position / lift','Width']},
 {key:'penis',label:'Penis / glans',region:'Penis / glans',color:'#f9a8d4',aspects:['Appearance','Color','Engorgement','Foreskin position','Length / width']},
 {key:'left-foot',label:'Left foot',region:'Feet',color:'#7dd3fc',aspects:['Position','Color','Angle']},
 {key:'right-foot',label:'Right foot',region:'Feet',color:'#38bdf8',aspects:['Position','Color','Angle']},
 {key:'left-toes',label:'Left toes',region:'Toes',color:'#6ee7b7',aspects:['Position','Color','Angle']},
 {key:'right-toes',label:'Right toes',region:'Toes',color:'#34d399',aspects:['Position','Color','Angle']},
 {key:'skin',label:'Skin patch',region:'Skin',color:'#b7dc95',aspects:['Appearance','Color']},
 {key:'other',label:'Other',region:'Other',color:'#c2cbd4',aspects:['Appearance','Position']},
 ...['Left hand','Right hand','Left thigh','Right thigh','Left knee','Right knee','Left lower leg','Right lower leg','Pelvis','Abdomen','Chest','Head','Shoulders','Left arm','Right arm','Hand 1','Hand 2'].map((label,i)=>({
   key:label.toLowerCase().replaceAll(' ','-'),label,region:label,color:['#93c5fd','#60a5fa','#a3e635','#84cc16','#fda4af','#fb7185','#5eead4','#2dd4bf','#c084fc','#ffcf43','#ff718c','#f5d0fe','#a5b4fc','#bae6fd','#818cf8','#67e8f9','#22d3ee'][i],aspects:['Position','Appearance','Color'],
 })),
];
const lowerBody=['left-foot','right-foot','left-toes','right-toes','left-lower-leg','right-lower-leg','left-knee','right-knee','left-thigh','right-thigh','pelvis'];
const mainBody=['abdomen','penis','scrotum','left-hand','right-hand','left-thigh','right-thigh','pelvis','chest'];
export function visualCameraAreas(camera) {
 const key=camera?.key;
 const keys=key==='lower_body'||camera?.role==='feet'?lowerBody:key==='lateral'?[...mainBody,...lowerBody,'head','shoulders','left-arm','right-arm']:mainBody;
 return [...new Set([...keys,'skin','other'])].map(key=>VISUAL_AREAS.find(a=>a.key===key));
}
export function visualCameraScope(camera){
 if(camera?.key==='lower_body'||camera?.role==='feet')return 'Feet camera. Follow visible toes, feet, lower legs, knees, thighs and pelvis. Stay within that lower-body field.';
 if(camera?.key==='lateral')return 'Lateral camera. Inspect the visible side profile from head through toes, including torso, arms and hands. Occluded far-side limbs may be impossible to identify.';
 return 'Main camera. Inspect the dominant full-size image: visible hands, abdomen, thighs, genital anatomy and chest. Ignore every picture-in-picture inset.';
}
export function visualArea(shape={}){
 const explicit=VISUAL_AREAS.find(a=>a.key===shape.area_key||a.key===shape.body_area||a.label===shape.body_area);
 if(explicit)return explicit;
 const text=`${shape.label||''} ${shape.aspect||''}`.toLowerCase(),left=/left/.test(text),right=/right/.test(text);
 if(/scrot/.test(text))return VISUAL_AREAS[0];if(/peni|glans|shaft|foreskin|meatus/.test(text))return VISUAL_AREAS[1];
 if(/toe/.test(text)&&(left||right))return VISUAL_AREAS[left?4:5];
 if(/foot|feet|sole|heel|ankle/.test(text)&&(left||right))return VISUAL_AREAS[left?2:3];
 if(/foot|feet|sole|heel|ankle/.test(text))return {key:'feet',label:'Feet',region:'Feet',color:'#7dd3fc',aspects:['Position','Color','Angle']};
 if(/toe/.test(text))return {key:'toes',label:'Toes',region:'Toes',color:'#6ee7b7',aspects:['Position','Color','Angle']};
 return VISUAL_AREAS.find(a=>a.key===(/skin|color|colour|hue/.test(text)?'skin':'other'));
}
export const defaultRegionTool=key=>['abdomen','pelvis'].includes(key)?'rectangle':'ellipse';
export const isVisualRegion=shape=>shape.role==='region';
export function upsertVisualRegion(shapes,shape){
 if(!isVisualRegion(shape))return [...shapes,shape];
 const old=shapes.find(s=>isVisualRegion(s)&&visualArea(s).key===visualArea(shape).key);
 return old?shapes.map(s=>s.id===old.id?{...shape,id:old.id,legacy_marks:old.legacy_marks}:s):[...shapes,shape];
}
export function visualShapeBounds(shape){
 const xs=shape.points.map(p=>p.x),ys=shape.points.map(p=>p.y);return {left:Math.min(...xs),top:Math.min(...ys),right:Math.max(...xs),bottom:Math.max(...ys)};
}
export function resizeVisualShape(shape,point){
 const b=visualShapeBounds(shape),right=Math.max(b.left+.004,Math.min(1,point.x)),bottom=Math.max(b.top+.004,Math.min(1,point.y));
 return {...shape,points:shape.points.map((p,i)=>({x:b.left+(b.right-b.left<.0001?(i?1:0):(p.x-b.left)/(b.right-b.left))*(right-b.left),y:b.top+(b.bottom-b.top<.0001?(i?1:0):(p.y-b.top)/(b.bottom-b.top))*(bottom-b.top)}))};
}
export function visualResizeHit(shape,p,width,height,tolerance=12){
 const b=visualShapeBounds(shape);return Math.abs(p.x-b.right)*width<=tolerance&&Math.abs(p.y-b.bottom)*height<=tolerance;
}
export const VISUAL_TOOL_KEYS={v:'select',h:'highlight',c:'ellipse',r:'rectangle',d:'distance',a:'angle',p:'color',k:'scale'};
export function visualMeasurementLabel(area,tool){
 if(tool==='scale')return 'Camera scale';if(tool==='angle')return area.region==='Feet'?'Foot angle':area.region==='Toes'?'Toe angle':`${area.label} angle`;
 return area.key==='scrotum'?'Scrotal width':area.key==='penis'?'Penile length':`${area.label} distance`;
}

// Consolidate old aspect-by-aspect outlines in the editor, retaining originals
// inside the new region for inspection/export. Nothing is persisted until Apply.
export function normalizeVisualRegions(shapes=[]){
 const groups=new Map();for(const shape of shapes){if(['ellipse','rectangle','highlight','color'].includes(shape.type)&&!(visualArea(shape).key==='other'&&!isVisualRegion(shape))){const key=visualArea(shape).key;groups.set(key,[...(groups.get(key)||[]),shape]);}}
 const keep=new Map();for(const [key,items] of groups){const chosen=items.find(s=>isVisualRegion(s))||items.find(s=>/appearance|position/i.test(s.aspect||s.label))||items.find(s=>s.type!=='color')||items[0],area=visualArea(chosen);keep.set(key,{...chosen,type:chosen.type==='color'?'rectangle':chosen.type,role:'region',area_key:area.key,label:isVisualRegion(chosen)?chosen.label:area.label,aspect:area.region,color:area.color,legacy_marks:items.length>1||!isVisualRegion(chosen)?items.flatMap(s=>s.legacy_marks||[s]):chosen.legacy_marks});}
 const emitted=new Set();return shapes.flatMap(shape=>{const area=visualArea(shape);if((visualArea(shape).key==='other'&&!isVisualRegion(shape))||!['ellipse','rectangle','highlight','color'].includes(shape.type))return [{...shape,area_key:shape.type==='scale'?undefined:area.key}];if(emitted.has(area.key))return [];emitted.add(area.key);return [keep.get(area.key)];});
}
export function visualAreaGroups(shapes=[]){
 const result=[];for(const shape of shapes){if(shape.type==='scale')continue;const area=visualArea(shape);let group=result.find(g=>g.area.key===area.key);if(!group){group={area,shapes:[]};result.push(group);}group.shapes.push(shape);}return result;
}
