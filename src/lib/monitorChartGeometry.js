import {monitorSmoothValues,monitorSmoothPath} from './monitorNativeLayout.js';
// Port of Sarah Monitor ui/Charts.kt TrendChart/niceTicks (seconds in review,
// milliseconds in Kotlin). Rendering only; acquisition and evidence are untouched.
export function monitorNiceTicks(low,high,count){
  const span=high-low;if(!(span>0))return [low];
  const magnitude=10**Math.floor(Math.log10(span/Math.max(1,count)));
  const step=[1,2,2.5,5,10].map(n=>n*magnitude).find(n=>span/n<=Math.max(1,count))||10*magnitude;
  const first=Math.ceil(low/step)*step,out=[];
  for(let n=first;n<=high+1e-9&&out.length<20;n+=step)out.push(Math.abs(n)<1e-9?0:n);
  return out;
}
export function monitorBounds(values,minSpan=10,fixedBounds){
  if(fixedBounds?.length===2&&fixedBounds.every(Number.isFinite)&&fixedBounds[1]>fixedBounds[0])return fixedBounds;
  const known=values.filter(Number.isFinite);if(!known.length)return [0,minSpan];
  let low=Infinity,high=-Infinity;for(const value of known){low=Math.min(low,value);high=Math.max(high,value);}
  if(high-low<minSpan){const middle=(high+low)/2;low=middle-minSpan/2;high=middle+minSpan/2;}
  const pad=(high-low)*.1;return [low-pad,high+pad];
}
export function monitorPath(rows,key,{start,end,x,y,gapSeconds=30,breakBefore}={}){
  let previous=null;
  return rows.filter(row=>row.t>=start&&row.t<=end).map(row=>{
    const value=row[key];if(!Number.isFinite(value)){previous=null;return '';}
    const move=!previous||row.t-previous.t>gapSeconds||row.t<previous.t||row.gap||breakBefore?.(previous,row);
    previous=row;return `${move?'M':'L'}${x(row.t).toFixed(2)},${y(value).toFixed(2)}`;
  }).join(' ');
}

// Value-colored segments, as in Monitor. Join consecutive bands to keep SVGs small.
export function monitorBandPaths(rows,key,options,colorFor){
  const result=[];let previous=null,run=null;
  for(const row of rows){
    if(row.t<options.start||row.t>options.end)continue;
    if(!Number.isFinite(row[key])){previous=null;run=null;continue;}
    const broken=!previous||row.t-previous.t>(options.gapSeconds??30)||row.t<previous.t||row.gap||options.breakBefore?.(previous,row);
    if(broken){previous=row;run=null;continue;}
    const color=colorFor(row[key]);
    const a=`${options.x(previous.t).toFixed(2)},${options.y(previous[key]).toFixed(2)}`,b=`${options.x(row.t).toFixed(2)},${options.y(row[key]).toFixed(2)}`;
    if(run?.color===color)run.path+=` L${b}`;
    else{run={color,path:`M${a} L${b}`};result.push(run);}
    previous=row;
  }
  return result;
}

// Charts.kt splits gaps BEFORE smoothing. Drawing-only values never replace samples.
export function monitorCurveRuns(rows,key,{start,end,x,y,gapSeconds=30,breakBefore,smooth=true}={}){
  const runs=[];let run=[],previous=null;
  for(const row of rows){
    if(row.t<start||row.t>end)continue;
    if(!Number.isFinite(row[key])){previous=null;run=[];continue;}
    if(!previous||row.t-previous.t>gapSeconds||row.t<previous.t||row.gap||breakBefore?.(previous,row)){run=[];runs.push(run);}
    run.push(row);previous=row;
  }
  return runs.filter(r=>r.length).map(run=>{
    const values=smooth?monitorSmoothValues(run.map(r=>r[key])):run.map(r=>r[key]);
    const points=run.map((r,i)=>({x:x(r.t),y:y(values[i])}));
    return {points,path:smooth?monitorSmoothPath(points):points.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')};
  });
}
