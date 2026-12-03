// Direct rendering/layout port from PulsePointLabs/sarah-monitor @ 95ca52c6:
// ui/MonitorStyle.kt (ScaledCard, BigReading, smoothValues, drawSmoothTrend),
// overlay/TinyOverlay.kt. CSS pixels stand in for Compose dp; no acquisition math.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function monitorCardScale(width,height,designWidth=260,designHeight=230){
  const factor=clamp(Math.sqrt(width/designWidth*height/designHeight),.55,3.2);
  return Math.max(.55,Math.min(factor,Math.min(width/designWidth,height/designHeight)*1.35));
}
export function monitorReadingLayout(width,height,{chars=3,leading=false,trend=true,arrows=true,cardWidth=width,maxSize=180}={}){
  const leadingEm=leading?.8:0,arrowEm=arrows?.5:0,textEm=chars*.6+.1;
  const beside=Math.min(width/(textEm+leadingEm+arrowEm+(trend?1.2:0)+.05),height*.9);
  const below=trend?Math.min(width/(textEm+leadingEm+arrowEm+.05),height*.9/1.4):0;
  const vertical=trend&&below>beside*1.15;
  const font=Math.max(Math.min(17,height*.9),Math.min(vertical?below:beside,maxSize,cardWidth*.3));
  return {vertical,font,textEm,leadingEm,arrowEm};
}
export function monitorOverlayReadingLayout(width,height,{chars=3,leading=false,arrows=true,maxSize=180}={}){
  const leadingEm=leading?.8:0,arrowEm=arrows?.42:0,textEm=chars*.6+.1,numEm=textEm+leadingEm+arrowEm+.05;
  const beside=Math.min(width*.56/numEm,height*.88),below=Math.min(width/numEm,height*.6*.9);
  const vertical=width-beside*numEm-8<96||below>beside*1.1;
  return {vertical,font:Math.max(Math.min(17,width/numEm),Math.min(vertical?below:beside,maxSize)),textEm,leadingEm,arrowEm};
}
export function monitorTrendStrength(rows,key,at,fullScale=10){
  const recent=rows.filter(r=>r.t<=at&&at-r.t<=15&&Number.isFinite(r[key]));
  const earlier=rows.filter(r=>at-r.t>=45&&at-r.t<=60&&Number.isFinite(r[key]));
  if(!recent.length||!earlier.length)return 0;
  const mean=rs=>rs.reduce((sum,r)=>sum+r[key],0)/rs.length;
  return clamp((mean(recent)-mean(earlier))/fullScale,-1,1);
}
export function monitorTinyLayout(width,height,{chars=3,extras=0,trend=true,arrows=true}={}){
  const scale=clamp(Math.min(width/170,height/112),1,2.4);
  const chart=trend&&height>=58,chartHeight=chart?clamp(height*.3,14,30*scale*1.4):0;
  const headerHeight=15*scale,topHeight=height-chartHeight-4,numberHeight=topHeight-headerHeight;
  const showExtras=extras>0&&width>=140&&topHeight>=38,rowHeight=19*scale;
  const extraRows=showExtras?clamp(Math.floor((topHeight-4)/rowHeight),1,6):0;
  const extraColumns=showExtras&&extras>extraRows&&width>=330?2:1;
  const extraWidth=showExtras?Math.min(88*scale*extraColumns,width*(extraColumns===2?.58:.45)):0;
  const arrowWidth=arrows?9*scale:0;
  const font=Math.max(12,Math.min(numberHeight*.86,(width-extraWidth-arrowWidth-14)/(chars*.62+.1)));
  return {scale,chartHeight,headerHeight,topHeight,numberHeight,extraRows,extraColumns,extraWidth,arrowWidth,font};
}
export function monitorSmoothValues(values,window=5){
  if(values.length<window)return values;
  const half=Math.floor(window/2);
  return values.map((value,i)=>{if(i===values.length-1)return value;const span=values.slice(Math.max(0,i-half),Math.min(values.length,i+half+1));return span.reduce((sum,v)=>sum+v,0)/span.length;});
}
export function monitorSmoothPath(points){
  if(!points.length)return '';
  const xy=p=>`${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  let path=`M${xy(points[0])}`;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    path+=i===1?` L${xy(mid)}`:` Q${xy(a)} ${xy(mid)}`;
  }
  return path+` L${xy(points.at(-1))}`;
}
export function monitorTrendColor(strength){
  const stops=[[-1,[56,189,248]],[-.5,[45,212,191]],[0,[74,222,128]],[.5,[250,204,21]],[1,[248,113,113]]],t=clamp(strength,-1,1);
  for(let i=0;i<stops.length-1;i++){
    const [a,ca]=stops[i],[b,cb]=stops[i+1];
    if(t<=b){const f=(t-a)/(b-a);return `rgb(${ca.map((v,k)=>Math.round(v+(cb[k]-v)*f)).join(' ')})`;}
  }
  return 'rgb(248 113 113)';
}
// FitParts.kt ChipGrid's exact choice of inline/stacked, balanced columns and
// priority drops. Widths are measured using the same bundled Android fonts.
export function monitorChipGrid(width,inlineWidths,tileWidths,gap=4){
  const plan=widths=>{
    const n=widths.length;if(!n)return {cols:1,rows:0,clean:true};
    const widest=Math.max(...widths);let maxCols=1;
    for(let c=n;c>=1;c--)if((width-gap*(c-1))/c>=widest){maxCols=c;break;}
    const rows=Math.ceil(n/maxCols),cols=Math.ceil(n/rows),last=n-(rows-1)*cols;
    return {cols,rows,clean:(width-gap*(cols-1))/cols>=widest&&!(rows>1&&cols>1&&last===1)&&!(n>1&&cols===1)};
  };
  for(let keep=inlineWidths.length;keep>=Math.max(1,inlineWidths.length-2);keep--){
    const a=plan(inlineWidths.slice(0,keep)),b=plan(tileWidths.slice(0,keep));
    if(a.clean&&(!b.clean||a.rows<=b.rows))return {keep,stacked:false,cols:a.cols};
    if(b.clean)return {keep,stacked:true,cols:b.cols};
  }
  return {keep:tileWidths.length,stacked:true,cols:plan(tileWidths).cols};
}
