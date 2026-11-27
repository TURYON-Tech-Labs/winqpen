const { chromium } = require(process.env.WINQPEN_PLAYWRIGHT || 'playwright');
const fs=require('fs');
const root=process.cwd(), out=root+'/reviews/v0.2';
(async()=>{
 const browser=await chromium.launch({headless:true, ...(process.env.WINQPEN_BROWSER ? {executablePath:process.env.WINQPEN_BROWSER} : {})});
 const page=await browser.newPage({viewport:{width:1728,height:1117},deviceScaleFactor:1});
 const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8765/bench.html');
 await page.waitForFunction(()=>typeof stories!=='undefined' && stories.length===12 && stories.every(s=>s.r));
 const ids=['black-hole-bound','training-swarms','fpga','openais-meter','griottes-two-bugs'];
 const metrics=await page.evaluate(ids=>({
 browser:navigator.userAgent,kalamAvailable:document.fonts.check('36px Kalam'),
 stories:ids.map(id=>{const s=stories.find(s=>s.id===id),r=s.r;let cursor=0,beat=-1;const beats=[];
 s.cmds.forEach(c=>{if(c[0]==='say'){beat++;beats.push({line:beat+1,...s.voice.lines[beat],tracks:[]});}
 const n=({line:1,curve:1,box:1,arrow:3,marker:1,text:1})[c[0]]||0;
 const tr=r.tracks.slice(cursor,cursor+n);cursor+=n;if(beat>=0)beats[beat].tracks.push(...tr);});
 return {id,duration:r.dur,compileMs:s.ms,strokeVertices:r.sn,textRuns:r.tn/6,clickableBoxes:r.hits.filter(h=>h.box).length,
 textBounds:r.hits.filter(h=>!h.box),boxes:r.hits.filter(h=>h.box),
 beats:beats.map(b=>({line:b.line,start:b.start,end:b.end,text:b.text,drawStart:b.tracks[0]?.t0,drawEnd:b.tracks.at(-1)?.t1,idleAtEnd:b.end-(b.tracks.at(-1)?.t1||b.start)})),
 textOutside:r.hits.filter(h=>!h.box&&(h.x<0||h.y<0||h.x+h.w>1340||h.y+h.h>782))};})}),ids);
 for(const id of ids){
  const s=metrics.stories.find(s=>s.id===id);const times=[s.beats[1].end,s.beats[Math.floor(s.beats.length/2)].end,s.duration];
  for(let j=0;j<times.length;j++){
   await page.evaluate(({id,time})=>{open(stories.findIndex(s=>s.id===id),time);playing=false;draw();},{id,time:times[j]});
   await page.locator('#big').screenshot({path:`${out}/snapshots/${id}-${['early','middle','final'][j]}.png`});
  }
  await page.screenshot({path:`${out}/snapshots/${id}-bench.png`,fullPage:true});
 }
 await page.selectOption('#theme','paper');
 await page.locator('#big').screenshot({path:out+'/snapshots/griottes-two-bugs-paper.png'});
 await page.selectOption('#theme','tv');
 await page.locator('#big').screenshot({path:out+'/snapshots/griottes-two-bugs-tv.png'});
 await page.selectOption('#theme','dark');
 await page.locator('#hitsBtn').click();
 await page.locator('#stage').screenshot({path:out+'/snapshots/griottes-two-bugs-hits.png'});
 await page.locator('#hitsBtn').click();
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:out+'/snapshots/griottes-two-bugs-phone.png',fullPage:true});
 metrics.phone=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,stageWidth:document.getElementById('big').getBoundingClientRect().width}));
 metrics.errors=errors;fs.writeFileSync(out+'/metrics.json',JSON.stringify(metrics,null,2)+'\n');
 console.log(JSON.stringify({stories:metrics.stories.map(s=>({id:s.id,duration:s.duration,vertices:s.strokeVertices,textRuns:s.textRuns,clickableBoxes:s.clickableBoxes,textOutside:s.textOutside,idles:s.beats.map(b=>+b.idleAtEnd.toFixed(2))})),phone:metrics.phone,errors},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
