// Driver and rider in two separate browsers against the local emulators. Needs playwright-core and @sparticuz/chromium.
import {createRequire} from 'node:module'; import {serve} from './serve.mjs'; import fs from 'node:fs';
const req=createRequire(process.env.MODS+'/'); const {chromium:pw}=req('playwright-core'); const {default:cr}=await import(req.resolve('@sparticuz/chromium'));
const SHOT=process.env.SHOTS; fs.mkdirSync(SHOT,{recursive:true});
const DB='http://127.0.0.1:9000', PART=process.argv[2], NAME='demo-gryft-'+PART, NS='ns='+NAME, AU='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:', PORT=PART==='lost'?8124:8123, B=`http://127.0.0.1:${PORT}/`;
const EM=PART+'-driver@example.com', FAN=PART+'-fan@example.com'; let bad=0; const ok=(n,c,x='')=>{ if(!c) bad++; console.log((c?'ok   ':'FAIL ')+n+(x!==''?'  ['+x+']':'')); };
const admin=async(m,p,b)=>(await fetch(`${DB}/${p}.json?${NS}`,{method:m,headers:{Authorization:'Bearer owner'},body:b===undefined?undefined:JSON.stringify(b)})).json();
const mk=async(email,password)=>(await(await fetch(AU+'signUp?key=x',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})})).json()).localId;
const srv=await serve(PORT,NAME); await admin('PUT','',null);
await fetch(`${DB}/.settings/rules.json?${NS}`,{method:'PUT',headers:{Authorization:'Bearer owner'},body:fs.readFileSync(new URL('../database.rules.json',import.meta.url))});
ok('the real rules are on',(await fetch(`${DB}/hails.json?${NS}`)).status===401);
await admin('PUT','drivers/'+await mk(EM,'test-only-pw'),true); await mk(FAN,'test-only-pw');
const exe=await cr.executablePath(), args=cr.args.filter(a=>!/single-process|no-zygote|headless/.test(a));
const [b1,b2]=await Promise.all([pw.launch({executablePath:exe,args,headless:true}),pw.launch({executablePath:exe,args,headless:true})]);
const errs=[]; const tile='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#f2efe9" d="M0 0h256v256H0z"/><path d="M0 64h256M0 192h256M64 0v256M192 0v256" stroke="#fff" stroke-width="12"/><path d="M0 128h256" stroke="#f7c873" stroke-width="16"/></svg>';
async function phone(b,geo,perm=['geolocation','screen-wake-lock'],vp={width:390,height:760}){ const c=await b.newContext({viewport:vp,deviceScaleFactor:2,permissions:perm,geolocation:geo});
  await c.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/svg+xml',body:tile}));
  await c.addInitScript(()=>{window.__locks=[];const w=navigator.wakeLock;if(w){const q=w.request.bind(w);w.request=async t=>{try{const l=await q(t);__locks.push(l);return l}catch(e){__locks.push(String(e));throw e}}}});
  const p=await c.newPage(); p.on('pageerror',e=>errs.push(e.message)); return {c,p}; }
const G=(latitude,longitude)=>({latitude,longitude,accuracy:8});
const text=p=>p.evaluate(()=>{const o=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!n.data.trim()||/SCRIPT|STYLE/.test(e.tagName)||!e.checkVisibility({visibilityProperty:true}))continue;o.push(n.data.trim())}document.querySelectorAll('input').forEach(i=>i.checkVisibility()&&o.push(i.placeholder));return o.join(' ').replace(/©/g,'').replace(/\s+/g,' ').trim()});
const snap=async(p,n)=>{const t=await text(p),k=t.split(' ').length;await p.screenshot({path:`${SHOT}/${n}.png`});ok(`${n}: ${k} words`,k<=5,t)};
const until=async(p,re,ms=9000)=>{const t0=Date.now();for(;;){const t=await text(p);if(re.test(t))return true;if(Date.now()-t0>ms){console.log('     saw: '+t);return false}await new Promise(r=>setTimeout(r,200))}};
const place=p=>p.evaluate(()=>{const e=document.querySelector('.chariot');return e?e.style.transform:null}); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const login=async(p,e,w)=>{await p.fill('#email',e);await p.fill('#password',w);await p.click('#enter')};

const D=await phone(b1,G(29.9640,-90.0600)), R=await phone(b2,G(29.9600,-90.0640));
await Promise.all([D.p.goto(B+'driver/'),R.p.goto(B)]);
if(PART==='core'){
ok('off hours before the ride',await until(R.p,/No chariots near you 1,478y/)); await snap(R.p,'rider-off');
await R.p.click('#again'); ok('wait grows on tap',await until(R.p,/1,479y/));
await snap(D.p,'driver-login');
await login(D.p,EM,'nope-nope'); ok('wrong password refused',await until(D.p,/Wrong/)); await snap(D.p,'driver-wrong');
await login(D.p,FAN,'test-only-pw'); await sleep(1500); ok('a login not on the driver list is refused',await until(D.p,/Wrong/)&&await D.p.isVisible('#login'));
await login(D.p,EM,'test-only-pw'); ok('driver logs in',await until(D.p,/^Start$/)); await snap(D.p,'driver-idle');
ok('password not kept on the phone',!(await D.p.evaluate(()=>JSON.stringify(localStorage))).includes('test-only-pw'));
await D.p.click('#start'); ok('driver goes live',await until(D.p,/Live 0 hails/)); ok('rider sees the ride',await until(R.p,/Horse Hail/));
ok('screen kept awake',await D.p.evaluate(()=>__locks.some(l=>l.released===false)),await D.p.evaluate(()=>__locks.map(l=>typeof l==='string'?l:'lock released='+l.released).join()));
await sleep(1000); const a=(await admin('GET','ride')); await D.c.setGeolocation(G(29.9630,-90.0610)); await sleep(8000); const z=(await admin('GET','ride'));
ok('location moves in the database',a.lat===29.964&&z.lat===29.963,`${a.lat} to ${z.lat}`);
const heading=await R.p.evaluate(()=>document.querySelector('.chariot [data-pointer]').getAttribute('transform')); ok('rider sees the chariot turn south-west',/rotate\(1[123]\d/.test(heading||''),heading);
ok('rider was not asked for a location',(await admin('GET','hails'))===null); await snap(R.p,'rider-ride');
await R.p.click('#hail'); ok('rider gets minutes',await until(R.p,/\d+ min Horse Cancel/)); ok('driver sees the hail',await until(D.p,/Live 1 hail /)); await sleep(1200);
const seen=async(p,q)=>p.evaluate(q=>{const e=document.querySelector(q);if(!e)return false;const r=e.getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();return r.width>=26&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=m.bottom},q);
ok('rider sees their own dot and the chariot',await seen(R.p,'.pin i')&&await seen(R.p,'.chariot')); ok('driver sees the rider and the chariot',await seen(D.p,'.pin.hail i')&&await seen(D.p,'.chariot')); await snap(R.p,'rider-hailing'); await snap(D.p,'driver-hail');
await R.p.click('#hail'); ok('cancel clears it for the driver',await until(D.p,/Live 0 hails/)); ok('cancel deletes the location',(await admin('GET','hails'))===null);
const Q=await phone(b2,G(29.9625,-90.0605)); await Q.p.goto(B); await until(Q.p,/Hail/); await Q.p.click('#hail'); await until(D.p,/1 hail /); await Q.p.close({runBeforeUnload:false}); ok('closing the page clears the hail',await until(D.p,/0 hails/,4000));
const N=await phone(b2,undefined,[]); await N.p.goto(B); await until(N.p,/Hail/); await N.p.click('#hail'); ok('location refused',await until(N.p,/Location off Horse Hail/)); await snap(N.p,'rider-location-off');
const F=await phone(b2,G(30.05,-90.2)); await F.p.goto(B); await until(F.p,/Hail/); await F.p.click('#hail'); ok('too far',await until(F.p,/Too far Horse Hail/)); ok('too far sends nothing',(await admin('GET','hails'))===null); await N.c.close(); await F.c.close();
await R.p.click('#hail'); await until(D.p,/1 hail /); await D.p.click('.pin.hail'); ok('driver opens the hail',await until(D.p,/min Pickup/)); await snap(D.p,'driver-rider');
await D.p.click('#pickup'); ok('back to the ride',await until(D.p,/0 hails/)); ok('rider can tip',await until(R.p,/Horse Tip/,12000)); await snap(R.p,'rider-picked'); await sleep(500); ok('pickup leaves nothing behind',(await admin('GET','hails'))===null);
await R.p.click('#hail'); await R.p.waitForURL('**/tip/'); await R.p.waitForSelector('#tip'); await snap(R.p,'tip');
await R.p.click('#tip'); await R.p.waitForTimeout(1200); for(let i=0;i<3;i++){await R.p.click('#over');await R.p.waitForTimeout(500)} await snap(R.p,'tip-loot');
await R.p.goto(B+'tip/'); await R.p.click('header a'); ok('tip page leads back to the map',await until(R.p,/Horse Hail/));
await admin('PUT','ride',{lat:29.96,lng:-90.06,at:Date.now()-301000}); // caught between two updates, so read it straight away
ok('a five-minute-old location is withheld',(await fetch(`${DB}/ride.json?${NS}`)).status===401);
await D.p.click('#stop'); ok('driver stops',await until(D.p,/^Start$/)); ok('rider sees off hours',await until(R.p,/No chariots near you/)); ok('nothing left in the database',(await admin('GET','ride'))===null&&(await admin('GET','hails'))===null);
await D.p.click('#home'); await until(D.p,/Start/); await sleep(600); await D.p.click('#start'); ok('near the home spot: hidden',await until(D.p,/Hidden/)); await sleep(4000); ok('nothing is sent there',(await admin('GET','ride'))===null); await snap(D.p,'driver-hidden');
await D.c.setGeolocation(G(29.9700,-90.0610)); ok('shows up once away from it',await until(D.p,/Live/,15000)&&await until(R.p,/Horse Hail/)); await D.c.setGeolocation(G(29.9631,-90.0610)); ok('disappears coming home',await until(D.p,/Hidden/,15000)&&await until(R.p,/No chariots/)); 
await D.p.click('#stop'); await until(D.p,/Start/); await D.p.click('#leave'); ok('log out',await until(D.p,/Email Password/)); ok('login gone from the phone',!(await D.p.evaluate(()=>localStorage.getItem('gryft.login'))));
}else{
await login(D.p,EM,'test-only-pw'); await until(D.p,/^Start$/); await D.p.click('#start'); await until(D.p,/Live/); await until(R.p,/Horse Hail/);
await sleep(35000); ok('standing still for 35 s: still live',/Live/.test(await text(D.p))&&/Horse Hail/.test(await text(R.p)),Date.now()-(await admin('GET','ride')).at+' ms old');
await D.p.reload(); ok('reload mid-ride carries on without a login',await until(D.p,/Live/));
await R.p.click('#hail'); await until(D.p,/1 hail /);
await D.c.setOffline(true); const t0=Date.now(); ok('driver told: no signal',await until(D.p,/No signal/,35000),Math.round((Date.now()-t0)/1000)+' s'); await snap(D.p,'driver-no-signal');
ok('rider told: chariot lost',await until(R.p,/Chariot lost/,75000),Math.round((Date.now()-t0)/1000)+' s'); await snap(R.p,'rider-lost'); ok('chariot is off the map while lost',(await place(R.p))===null);
await D.c.setOffline(false); ok('signal back, both recover',await until(D.p,/Live/,20000)&&await until(R.p,/min Horse Cancel/,15000));
}
ok('no page errors',!errs.length,errs.join(' | '));
console.log(bad?bad+' FAILED':'all passed'); await Promise.all([b1.close(),b2.close()]); srv.close(); process.exit(bad?1:0);
