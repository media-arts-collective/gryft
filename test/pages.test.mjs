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
const text=p=>p.evaluate(()=>{const o=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!n.data.trim()||/SCRIPT|STYLE/.test(e.tagName)||!e.checkVisibility({visibilityProperty:true}))continue;o.push(n.data.trim())}document.querySelectorAll('input').forEach(i=>i.checkVisibility()&&o.push(i.type==='text'&&i.value||i.placeholder));return o.join(' ').replace(/©/g,'').replace(/\s+/g,' ').trim()});
const snap=async(p,n,max=5)=>{const t=await text(p),k=t.split(' ').length;await p.screenshot({path:`${SHOT}/${n}.png`});ok(`${n}: ${k} words`,k<=max,t)};
const until=async(p,re,ms=9000)=>{const t0=Date.now();for(;;){const t=await text(p);if(re.test(t))return true;if(Date.now()-t0>ms){console.log('     saw: '+t);return false}await new Promise(r=>setTimeout(r,200))}};
const place=p=>p.evaluate(()=>{const e=document.querySelector('.chariot');return e?e.style.transform:null}); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// the ride page: pick the person on the first page, fill in where, press Ride, pay in the pretend prompt
const ride=async(p,where)=>{if(await p.isVisible('#patron'))await p.click('#patron');if(where!==undefined)await p.fill('#where',where);else await until(p,/^OpenStreetMap Ride .+ & .+$/);await p.click('#go');await sleep(150);if(await p.isVisible('#paid'))await p.click('#paid')};
const when=async(f,ms=9000)=>{const t0=Date.now();for(;;){if(await f())return true;if(Date.now()-t0>ms)return false;await sleep(200)}};
const state=(p,want,ms)=>when(()=>p.evaluate(w=>{const e=document.querySelector('#state');return !document.querySelector('#riding').hidden&&e.getAttribute('aria-label')===w},want),ms);   // shown as a picture, so read its hidden label
const hails=(p,n,ms)=>when(()=>p.evaluate(n=>document.querySelectorAll('.pin.hail,#asks button').length===n,n),ms);
const WAIT=/^OpenStreetMap Cancel Bourbon & Dumaine$/, OUT=/^OpenStreetMap Cancel$/, FORM=/^OpenStreetMap Ride Bourbon & Dumaine$/;
const login=async(p,e,w)=>{await p.fill('#email',e);await p.fill('#password',w);await p.click('#enter')};

const D=await phone(b1,G(29.9640,-90.0600)), R=await phone(b2,G(29.9600,-90.0640));
await Promise.all([D.p.goto(B+'driver/'),R.p.goto(B)]);
if(PART==='core'){
await R.p.click('#patron'); await until(R.p,FORM); await snap(R.p,'rider-form');
await ride(R.p); ok('no chariot out: the request waits on the same page',await until(R.p,WAIT)&&!(await R.p.isVisible('#ride'))); await snap(R.p,'rider-waiting'); await sleep(3500); ok('and nothing is sent yet',(await admin('GET','hails'))===null&&WAIT.test(await text(R.p)));
await R.p.click('#go'); ok('cancel while waiting',await until(R.p,FORM)); await R.p.click('#go'); await until(R.p,WAIT);
await snap(D.p,'driver-login');
await login(D.p,EM,'nope-nope'); ok('wrong password refused',await when(()=>D.p.isVisible('#wrong'))&&(await D.p.evaluate(()=>document.querySelector('#wrong').getAttribute('aria-label')))==='Wrong'); await snap(D.p,'driver-wrong');
await login(D.p,FAN,'test-only-pw'); await sleep(1500); ok('a login not on the driver list is refused',await D.p.isVisible('#wrong')&&await D.p.isVisible('#login'));
await login(D.p,EM,'test-only-pw'); ok('driver logs in',await until(D.p,/^Start$/)); await snap(D.p,'driver-idle');
ok('password not kept on the phone',!(await D.p.evaluate(()=>JSON.stringify(localStorage))).includes('test-only-pw'));
await D.p.click('#start'); ok('driver goes live',await state(D.p,'Live')); ok('the waiting request goes out on Start',await until(R.p,OUT)&&await hails(D.p,1)); await sleep(1200);
ok('screen kept awake',await D.p.evaluate(()=>__locks.some(l=>l.released===false)));
const seen=async(p,q)=>p.evaluate(q=>{const e=document.querySelector(q);if(!e)return false;const r=e.getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();return r.width>=26&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=m.bottom},q);
ok('rider sees their own dot and the chariot',await seen(R.p,'.pin i')&&await seen(R.p,'.chariot')); ok('driver sees the rider and the chariot',await seen(D.p,'.pin.hail i')&&await seen(D.p,'.chariot')); await snap(R.p,'rider-out'); await snap(D.p,'driver-hail');
const a=(await admin('GET','ride')); await D.c.setGeolocation(G(29.9630,-90.0610)); await sleep(8000); const z=(await admin('GET','ride'));
ok('location moves in the database',a.lat===29.964&&z.lat===29.963,`${a.lat} to ${z.lat}`);
const heading=await R.p.evaluate(()=>document.querySelector('.chariot [data-pointer]').getAttribute('transform')); ok('rider sees the chariot turn south-west',/rotate\(1[123]\d/.test(heading||''),heading);
await R.p.click('#hail'); ok('cancel goes back to the form',await until(R.p,FORM)); ok('cancel clears it for the driver',await hails(D.p,0)); ok('cancel deletes the location',(await admin('GET','hails'))===null);
const Q=await phone(b2,G(29.9625,-90.0605)); await Q.p.goto(B); await ride(Q.p); await hails(D.p,1); await Q.p.close({runBeforeUnload:false}); ok('closing the page clears the request',await hails(D.p,0,4000));
const N=await phone(b2,undefined,[]); await N.p.goto(B); await N.p.click('#patron'); await sleep(300); ok('location refused: the box is empty',(await text(N.p))==='OpenStreetMap Ride Location'); await N.p.click('#go'); await sleep(200); ok('Ride does nothing without a location',(await text(N.p))==='OpenStreetMap Ride Location'); await ride(N.p,'Current location'); ok('typed "Current location" with location off: back to an empty box',await until(N.p,/^Ride Location$/)&&(await admin('GET','hails'))===null); await snap(N.p,'rider-no-location'); await N.c.close();
await ride(R.p); await hails(D.p,1); await D.p.click('.pin.hail'); ok('driver opens the request',await until(D.p,/^OpenStreetMap Pickup$/)); await snap(D.p,'driver-rider');
await D.p.click('#pickup'); ok('back to the ride',await hails(D.p,0)); ok('rider can tip',await until(R.p,/^OpenStreetMap Tip$/,12000)); await snap(R.p,'rider-picked'); await sleep(500); ok('pickup leaves nothing behind',(await admin('GET','hails'))===null);
await R.p.click('#hail'); await R.p.waitForURL('**/tip/'); await R.p.waitForSelector('#tip'); await snap(R.p,'tip'); ok('the tip page says only Tip',(await text(R.p))==='Tip',await text(R.p));
await R.p.click('#tip'); await R.p.waitForTimeout(1200); for(let i=0;i<3;i++){await R.p.click('#over');await R.p.waitForTimeout(500)} await snap(R.p,'tip-loot');
await R.p.goto(B+'tip/'); await R.p.click('header a'); ok('tip page leads back to the ride page',await until(R.p,FORM)); await ride(R.p); ok('paid once, not asked again',await until(R.p,OUT)); await R.p.click('#hail'); await hails(D.p,0);
const W=await phone(b2,G(29.9600,-90.0640)); await W.p.goto(B); await ride(W.p,'  Frenchmen   & <b>Royal</b> '); ok('typed place: driver sees the words, as plain text',await until(D.p,/Frenchmen & <b>Royal<\/b> /)&&await D.p.evaluate(()=>!document.querySelector('#asks b'))); const hs=Object.values(await admin('GET','hails')||{}); ok('typed place: no position is sent',hs.length===1&&hs[0].place==='Frenchmen & <b>Royal</b>'&&!('lat' in hs[0]),JSON.stringify(hs[0])); await snap(D.p,'driver-typed',99);
await D.p.click('#asks button'); ok('driver opens it',await until(D.p,/Royal<\/b> Pickup/)); await D.p.click('#pickup'); ok('typed place: rider can tip',await until(W.p,/^OpenStreetMap Tip$/,12000)); await W.c.close();
const M=await phone(b2,G(29.9600,-90.0640)); await M.p.goto(B); await ride(M.p,'x'.repeat(60)); await hails(D.p,1); ok('long text is cut to 40',Object.values(await admin('GET','hails'))[0].place.length===40);
await admin('PUT','ride',{lat:29.96,lng:-90.06,at:Date.now()-301000}); // caught between two updates, so read it straight away
ok('a five-minute-old location is withheld',(await fetch(`${DB}/ride.json?${NS}`)).status===401);
await D.p.click('#stop'); ok('driver stops',await until(D.p,/^Start$/)); ok('the rider keeps waiting for the next ride',await until(M.p,/^Cancel x+$/)); await sleep(500); ok('nothing left in the database',(await admin('GET','ride'))===null&&(await admin('GET','hails'))===null);
await D.p.click('#start'); ok('and is asked for again on the next Start',await hails(D.p,1,12000)); await M.p.click('#hail'); await hails(D.p,0); await M.c.close(); await D.p.click('#stop'); await until(D.p,/^Start$/);
await D.p.click('#home'); await until(D.p,/Start/); await sleep(600); await D.p.click('#start'); ok('near the home spot: hidden',await state(D.p,'Hidden')); await sleep(4000); ok('nothing is sent there',(await admin('GET','ride'))===null); await snap(D.p,'driver-hidden');
await D.c.setGeolocation(G(29.9700,-90.0610)); ok('shows up once away from it',await state(D.p,'Live',15000)&&await when(async()=>(await admin('GET','ride'))!==null)); await D.c.setGeolocation(G(29.9631,-90.0610)); ok('disappears coming home',await state(D.p,'Hidden',15000)&&await when(async()=>(await admin('GET','ride'))===null));
await D.p.click('#stop'); await until(D.p,/Start/); await D.p.click('#leave'); ok('log out',await until(D.p,/Email Password/)); ok('login gone from the phone',!(await D.p.evaluate(()=>localStorage.getItem('gryft.login'))));
}else{
await login(D.p,EM,'test-only-pw'); await until(D.p,/^Start$/); await D.p.click('#start'); await state(D.p,'Live'); await ride(R.p); await until(R.p,OUT);
await sleep(35000); ok('standing still for 35 s: still live',await state(D.p,'Live',500)&&OUT.test(await text(R.p))&&await hails(D.p,1,500),Date.now()-(await admin('GET','ride')).at+' ms old');
await D.p.reload(); ok('reload mid-ride carries on without a login',await state(D.p,'Live')&&await hails(D.p,1));
await D.c.setOffline(true); const t0=Date.now(); ok('driver told: no signal',await state(D.p,'No signal',35000),Math.round((Date.now()-t0)/1000)+' s'); await snap(D.p,'driver-no-signal');
ok('rider: the map turns gray and the chariot goes off it',await when(()=>R.p.evaluate(()=>document.querySelector('#view').className==='lost'&&!document.querySelector('.chariot')),75000),Math.round((Date.now()-t0)/1000)+' s'); await snap(R.p,'rider-lost');
await D.c.setOffline(false); ok('signal back, both recover',await state(D.p,'Live',20000)&&await when(()=>R.p.evaluate(()=>document.querySelector('#view').className===''&&!!document.querySelector('.chariot')),15000));
}
ok('no page errors',!errs.length,errs.join(' | '));
console.log(bad?bad+' FAILED':'all passed'); await Promise.all([b1.close(),b2.close()]); srv.close(); process.exit(bad?1:0);
