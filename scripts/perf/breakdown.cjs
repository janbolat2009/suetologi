const { chromium } = require('playwright')
;(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});const ctx=await b.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});const p=await ctx.newPage();const c=await ctx.newCDPSession(p);await c.send('Network.enable');
const u={},t={};c.on('Network.requestWillBeSent',e=>{u[e.requestId]=e.request.url});c.on('Network.responseReceived',e=>{t[e.requestId]=e.type});
const rows=[];c.on('Network.loadingFinished',e=>rows.push([e.encodedDataLength,t[e.requestId],new URL(u[e.requestId]).pathname]));
await p.goto('http://localhost:3200'+(process.argv[2]||'/ru'),{waitUntil:'networkidle'});
const by={};for(const [n,ty] of rows)by[ty]=(by[ty]||0)+n;console.log(Object.entries(by).map(([k,v])=>k+' '+(v/1024).toFixed(0)+'KB').join(' | '));
rows.sort((a,b)=>b[0]-a[0]).slice(0,12).forEach(r=>console.log((r[0]/1024).toFixed(1).padStart(6),r[1].padEnd(10),r[2]));await b.close()})()
