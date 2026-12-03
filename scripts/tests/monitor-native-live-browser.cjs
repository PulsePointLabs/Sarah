const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await b.newPage({viewport:{width:1440,height:1080}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:5175/scripts/tests/fixtures/civet-live-monitor.html?native=1');
 const wide=p.locator('#wide'),small=p.locator('#compact');await wide.locator('[data-monitor-native="Cards.PelvicCard.LiveAdapter"]').waitFor();
 assert.equal(await wide.locator('.monitor-native-unit').innerText(),'mmHg');assert.match(await wide.innerText(),/14/);
 await wide.getByLabel('Pressure card view').selectOption('burst');assert.match(await wide.innerText(),/No resolved run yet/);
 await wide.getByRole('button',{name:'Inspect',exact:true}).click();await p.getByRole('button',{name:'Calibrate',exact:true}).waitFor();await p.getByRole('button',{name:'Close monitor',exact:true}).click();
 await p.getByRole('button',{name:'missing',exact:true}).click();assert.equal(await wide.locator('.monitor-metric-value').innerText(),'—');assert.equal(await small.locator('.monitor-metric-value').innerText(),'—');
 assert.deepEqual(errors,[]);console.log('PASS live native pressure face: mmHg display, original samples and withheld stale value, burst controls, retained inspector/calibration');
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
