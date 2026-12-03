import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monitorCardScale,monitorTinyLayout,monitorTrendColor,monitorTrendStrength,monitorSmoothValues,monitorChipGrid} from './monitorNativeLayout.js';
import {monitorCurveRuns} from './monitorChartGeometry.js';
import {monitorPressureDisplay} from './monitorPressureDisplay.js';
import {monitorPanelStyle} from './monitorNativeSurface.js';
test('native card scale and minimum strip retain source geometry',()=>{
 assert.equal(monitorCardScale(260,230),1);assert.equal(monitorCardScale(26,23),.55);
 const s=monitorTinyLayout(76,44);assert.equal(s.chartHeight,0);assert.equal(s.headerHeight,15);assert.ok(s.font>=12&&s.font<26);
 assert.equal(monitorTinyLayout(160,100,{extras:3}).extraRows,3);
});
test('trend color follows direction, not absolute physiology',()=>{
 assert.equal(monitorTrendColor(0),'rgb(74 222 128)');assert.equal(monitorTrendColor(1),'rgb(248 113 113)');assert.equal(monitorTrendColor(-1),'rgb(56 189 248)');
 const rows=Array.from({length:61},(_,t)=>({t,hr:t<30?100:110}));assert.equal(monitorTrendStrength(rows,'hr',60),1);assert.equal(monitorTrendStrength(rows,'hr',0),0);
});
test('native curves split nulls and time/calibration gaps before smoothing',()=>{
 const rows=Array.from({length:12},(_,t)=>({t,v:t===5?null:t<5?10:90,segment:t<9?0:1})),before=JSON.stringify(rows);
 const runs=monitorCurveRuns(rows,'v',{start:0,end:12,x:v=>v,y:v=>v,breakBefore:(a,b)=>a&&a.segment!==b.segment});
 assert.equal(runs.length,3);assert.ok(runs[0].path.includes('Q'));assert.ok(runs[0].points.every(p=>p.y===10));assert.equal(runs.at(-1).points.at(-1).y,90);assert.equal(JSON.stringify(rows),before);
 assert.equal(monitorSmoothValues([1,3,8,2,10,100]).at(-1),100);
});
test('chip packing keeps balanced rows and pressure units never alter input',()=>{
 assert.deepEqual(monitorChipGrid(300,[70,70,70],[50,50,50]),{keep:3,stacked:false,cols:3});
 const value=2;assert.ok(Math.abs(monitorPressureDisplay('mmHg').value(value)-15.001234)<.00001);assert.equal(value,2);assert.equal(monitorPressureDisplay('mmHg').value(null),null);
 const panel=monitorPanelStyle('52,227,126',.45);assert.equal(panel.opacity,undefined);assert.match(panel.background,/0.45/);
});
