// The first page, the ride page and the payment step, off hours. Needs playwright-core, @sparticuz/chromium and the local database, empty.
import {createRequire} from 'node:module'; import {serve} from './serve.mjs'; import fs from 'node:fs';
const req=createRequire(process.env.MODS+'/'); const {chromium:pw}=req('playwright-core'); const {default:cr}=await import(req.resolve('@sparticuz/chromium'));
const SHOT=process.env.SHOTS; fs.mkdirSync(SHOT,{recursive:true}); const PORT=8125, B=`http://127.0.0.1:${PORT}/`;
let bad=0; const ok=(n,c,x='')=>{ if(!c) bad++; console.log((c?'ok   ':'FAIL ')+n+(x!==''?'  ['+x+']':'')); };
const srv=await serve(PORT,'demo-gryft-first'), real=fs.readFileSync(new URL('../docs/config.js',import.meta.url),'utf8');
const b=await pw.launch({executablePath:await cr.executablePath(),args:cr.args.filter(a=>!/single-process|no-zygote|headless/.test(a)),headless:true});
const errs=[], asked=[], sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function phone(change='',vp={width:390,height:760}){ const c=await b.newContext({viewport:vp,deviceScaleFactor:2,permissions:['geolocation'],geolocation:{latitude:29.96,longitude:-90.064,accuracy:8}});
  await c.route('https://tile.openstreetmap.org/**',r=>r.abort());
  await c.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:real+";GRYFT.database='http://127.0.0.1:9000/?ns=demo-gryft-first';GRYFT.pass={price:'$100',link:'',test:true};"+change}));
  const p=await c.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('request',r=>asked.push(r.url())); return p; }
const text=p=>p.evaluate(()=>{const o=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!n.data.trim()||/SCRIPT|STYLE/.test(e.tagName)||e.closest('.leaflet-control-attribution')||!e.checkVisibility({visibilityProperty:true}))continue;o.push(n.data.trim())}document.querySelectorAll('input').forEach(i=>i.checkVisibility()&&o.unshift(i.value||i.placeholder));return o.join(' ').replace(/\s+/g,' ').trim()});
const is=async(p,want)=>{const t0=Date.now();let t;do{t=await text(p);if(t===want)break;await sleep(50)}while(Date.now()-t0<3000);const n=t?t.split(' ').length:0;ok(`"${want}", ${n} words`,t===want&&n<=5,t===want?'':t)};
const shot=(p,n)=>p.screenshot({path:`${SHOT}/${n}.png`}), kept=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
const FORM='Bourbon & Dumaine Ride', WAIT='Bourbon & Dumaine Cancel';

const p=await phone(); await p.goto(B); await is(p,''); await shot(p,'1-first');
ok('two choices, each with a hidden label',(await p.evaluate(()=>[...document.querySelectorAll('button')].filter(e=>e.checkVisibility()).map(e=>e.getAttribute('aria-label')).join()))==='Ride,Work'); ok('nothing kept before a choice',(await kept(p))==='{}');
await p.click('#patron'); await is(p,'Bourbon & Dumaine Ride'); await shot(p,'2-ride'); ok('one box and one button over the map, nothing else',(await p.evaluate(()=>[...document.querySelectorAll('input,button,a,svg')].filter(e=>e.checkVisibility()&&!e.closest('.leaflet-control-attribution')).length))===2);
ok('only the choice is kept',(await kept(p))==='{"gryft.side":"patron"}',await kept(p));
await p.reload(); await is(p,'Bourbon & Dumaine Ride');
await p.fill('#where','   '); await p.click('#go'); ok('Ride needs a location',await p.isVisible('#to')); await p.fill('#where','Frenchmen & Royal'); await is(p,'Frenchmen & Royal Ride');
await p.click('#go'); await is(p,'Test Season pass $100 Pay'); await shot(p,'3-pay'); ok('no card boxes in the payment step',await p.evaluate(()=>!document.querySelector('#pay input,#pay iframe,#pay form')));
await p.click('#shut'); await sleep(150); await is(p,'Frenchmen & Royal Ride'); ok('closing the prompt leaves no paid mark',!(await kept(p)).includes('paid'));
await p.click('#go'); await is(p,'Test Season pass $100 Pay'); await p.evaluate(()=>history.back()); await sleep(150); await is(p,'Frenchmen & Royal Ride'); ok('Back closes it too',!(await kept(p)).includes('paid'));
await p.click('#go'); await p.click('#paid'); await is(p,'Frenchmen & Royal Cancel'); await shot(p,'4-waiting'); ok('the phone keeps its marks, the open request and no position',/"gryft.paid":"1"/.test(await kept(p))&&/gryft.ask/.test(await kept(p))&&!/lat|lng/.test(await kept(p)),await kept(p));
ok('still the same page, the box locked',await p.evaluate(()=>document.querySelector('#where').readOnly&&document.querySelector('#ride').hidden)); await p.click('#go'); await is(p,'Frenchmen & Royal Ride'); await p.click('#go'); await is(p,'Frenchmen & Royal Cancel');
await p.reload(); await is(p,'Frenchmen & Royal Cancel'); await p.click('#go'); await is(p,'Frenchmen & Royal Ride'); await p.reload(); await is(p,'Bourbon & Dumaine Ride'); await p.click('#go'); await is(p,WAIT);
await p.goto(B+'driver/'); await p.goto(B+'#reset'); await is(p,''); ok('#reset clears both marks',(await kept(p))==='{}');
await p.click('#worker'); await sleep(200); ok('the worker lands on the driver page',p.url()===B+'driver/'); await is(p,'Password Email Go'); await shot(p,'5-worker');
await p.goto(B); await sleep(200); ok('and goes straight there next time',p.url()===B+'driver/');

// the other ways to set up payment in config.js
const link=await phone("GRYFT.pass={price:'$250',link:'https://pay.example.com/x',test:true}"); await link.goto(B); await link.click('#patron'); await is(link,'Bourbon & Dumaine Ride'); await link.click('#go'); await is(link,'Season pass $250 Pay'); await shot(link,'x-price');
await link.goto(B+'driver/'); await link.goto(B+'?paid'); await is(link,'Bourbon & Dumaine Ride'); ok('back from the payment page: marked',(await kept(link)).includes('"gryft.paid":"1"')&&!link.url().includes('?paid')); await link.click('#go'); await is(link,WAIT);
const fake=await phone(); await fake.goto(B+'?paid'); ok('?paid means nothing without a payment link',!(await kept(fake)).includes('paid'));
for(const l of ['http://pay.example.com','javascript:alert(1)']){const q=await phone(`GRYFT.pass={link:${JSON.stringify(l)}}`);await q.goto(B);await q.click('#patron');await is(q,'Bourbon & Dumaine Ride');await q.click('#go');await is(q,WAIT)}
const free=await phone('delete GRYFT.pass'); await free.goto(B); await free.click('#patron'); await is(free,'Bourbon & Dumaine Ride'); await free.click('#go'); await is(free,WAIT);
const none=await phone("GRYFT.database=''"); await none.goto(B); await none.click('#patron'); await is(none,FORM); await none.click('#go'); await sleep(200); ok('no database: Ride is grayed out, asks for no money and claims nothing',(await text(none))===FORM&&await none.evaluate(()=>document.querySelector('#go').disabled)&&!(await none.isVisible('#pay')));
ok('only our own files and the map are asked for',asked.every(u=>u.startsWith(B)||u.startsWith('https://tile.openstreetmap.org/')||u.startsWith('http://127.0.0.1:9000/')));
ok('no page errors',!errs.length,errs.join(' | '));
console.log(bad?bad+' FAILED':'all passed'); await b.close(); srv.close(); process.exit(bad?1:0);
