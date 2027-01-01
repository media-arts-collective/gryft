/* Gryft Lux: the way in. A member who opens Lux sees the winged horse run over the sky and
   leave a rainbow behind it. The rainbow is a door. It opens, they step through, and they come out on the
   live map. On the way in it plays too, when their email is accepted, and opens on the page that is there. One word, Lux, in the door while it is shut. No sound.

   portal.next()    on the way in: the next Lux page in this tab plays it, once.
   portal.start(o)  on the Lux page: plays it with {}, or with nothing if it's due, and with false it doesn't.
                    { here: true } plays it on this page, and leaves next() for the page it's meant for.
                    In a tab that nobody looks at yet it waits until somebody does. The map loads and works underneath all along.
   portal.on        true until it's over. portal.over(f) calls f then, or now if nothing plays.

   It can't get in the way: a tap or a key ends it, and so does a page out of sight, a lost graphics chip,
   an error, a phone too slow to draw it, and in any case a timer. The picture's brightness goes up and down
   once, so nothing flashes: that is measured by test/portal.html.
   Where the graphics chip can't draw it, and with reduced motion, the same horse and door play as a
   picture on a card in the middle, and the screen around it only fades. The picture is door.webp:
   this scene, 25 times a second, see-through where the map shows. tools/door.mjs makes it, again after
   any change to the scene. It's fetched only then, and if it doesn't come the card gets a simpler
   rainbow, drawn flat. */
'use strict';
window.portal = (() => {
  const KEY = 'gryft.portal', WORD = 1.1, END = 5.3 + WORD, CLEAR = 4.45 + WORD, HOLD = 3000, LAST = 12000, COME = 4000; // seconds of the picture. WORD: how long the door stays shut, so that its word can be read. CLEAR: the map can be touched. HOLD: ms it waits for the page. LAST: ms on the wall clock, whatever happens. COME: ms the moving picture gets to arrive
  const HORSE = (document.querySelector('[data-mark] path') || {}).outerHTML || (typeof MARK === 'string' ? MARK : '');
  const FILM = ((document.currentScript || {}).src || '').replace(/portal\.js.*/, '') + 'door.webp?2'; let shows = 0;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = false, waiting = [];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a)), soft = k => k * k * (3 - 2 * k), softer = k => k * k * k * (k * (6 * k - 15) + 10);

  /* ---------- the scene ----------
     One unit is half a phone's width. The eye is at the origin, the water is EYE below it, and the
     door stands Z ahead: straight posts and a round top, R from its middle line to the inner edge, W the rainbow. */
  const EYE = .78, MID = .16, R = .5, W = .29, LEG = EYE + MID, RUN = R + W / 2, LONG = 2 * LEG + Math.PI * RUN;
  const along = a => {                                         // a place on the rainbow, 0 at the left foot, 1 at the right, and which way it runs
    const s = a * LONG; if (s < LEG) return [-RUN, s - EYE, Math.PI / 2]; if (s > LONG - LEG) return [RUN, LONG - s - EYE, -Math.PI / 2];
    const w = Math.PI - (s - LEG) / RUN; return [RUN * Math.cos(w), MID + RUN * Math.sin(w), w - Math.PI / 2];
  };
  const ran = t => softer(seg(t, .8, 1.98)) * 1.04;           // how far the horse has run
  /* The start is played slower, while the horse is large and turns: that keeps its edges from flickering. */
  const SLOW = 1.4, film = r => r < .3 ? r : r < 1.1 + SLOW - 1 ? .3 + (r - .3) * .8 / (SLOW - .2) : r - SLOW + 1;
  /* The first door is shut from 1.75 on, and the word stands in it. Whatever opens it goes by u, which waits for that. */
  const SHUT = 1.75, after = t => t < SHUT ? t : Math.max(SHUT, t - WORD);
  function scene(t, big) {
    const u = after(t), go = seg(u, 2.15, 3.35), walk = go * go * (1.7 - .7 * go), step = Math.sin(walk * Math.PI * 2);
    const s = { t, u, say: soft(seg(t, 1.2, 1.5)) * (1 - soft(seg(t, SHUT + WORD - .2, SHUT + WORD))), night: Math.pow(seg(t, .1, .9), 1.35) * 3.4, ran: ran(t), door: softer(seg(u, SHUT, 2.5)) };
    s.z = 1 - 1.02 * walk - .018 * step * (1 - go); s.bob = .02 * Math.abs(Math.sin(walk * Math.PI * 2)) * (1 - go);
    s.fly = Math.pow(seg(u, 2.1, 4.6), 1.6) * 5.2;             // how far the light has streamed by
    s.end = .1 + 9 * Math.pow(1 - seg(u, 2.9, CLEAR - WORD), 2.6);     // how far ahead the map is
    s.map = seg(u, 2.95, 3.35);
    /* the horse: from the middle of the screen to the left foot, over the top, and in by the right */
    const to = soft(seg(t, .32, 1)), [x, y, dir] = along(mix(.07, .95, Math.min(1, s.ran))), size = mix(big, .5, to);
    const lift = Math.sin(to * Math.PI) * .16;
    s.horse = [mix(0, x, to), mix(0, y, to) - lift, mix(0, dir, soft(seg(t, .45, 1.05))), size, 1 - seg(t, 1.88, 2.02)];
    /* and ahead of us in the light, until it runs out on the map */
    const f = seg(u, 2.35, 4.3); s.lead = [.05 * Math.sin(t * 2.2), .02 + .035 * Math.sin(t * 7) - .02, .1 * Math.sin(t * 7 + 1), mix(.26, .9, f * f), soft(seg(u, 2.35, 2.75)) * (1 - soft(seg(u, 3.75, 4.3)))];
    return s;
  }

  /* The word, white and lit, as a picture as wide as the door is inside. In the pages' own letters, once they are there. */
  const LETTERS = '800 200px Outfit, sans-serif';
  function word() {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 512; g.font = LETTERS; const k = 410 / g.measureText('Lux').width; g.font = LETTERS.replace('200', Math.round(200 * k));
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText('L'), y = 256 + m.actualBoundingBoxAscent / 2; g.fillStyle = '#fff'; g.shadowColor = '#ff7ad9'; g.shadowBlur = 44; g.fillText('Lux', 256, y); g.shadowBlur = 0; g.fillText('Lux', 256, y); return c;
  }

  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  const RAINBOW = 'vec3 rainbow(float h){return clamp(.60+.44*cos(6.2832*(h+vec3(0.,.66,.36))),0.,1.);}\n';
  const FRAG = HEAD + `
uniform vec2 size;uniform float unit,t,night,ran,door,z,bob,fly,end,map,say;uniform vec4 horse,lead;uniform vec2 shown;uniform sampler2D mark,word;
const float EYE=${EYE.toFixed(4)},MID=${MID.toFixed(4)},R=${R.toFixed(4)},W=${W.toFixed(4)},LEG=${LEG.toFixed(4)},RUN=${RUN.toFixed(4)},LONG=${LONG.toFixed(4)};
${RAINBOW}
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float round_(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mod(i.x,n),b=mod(i.x+1.,n);return mix(mix(hash(vec2(a,i.y)),hash(vec2(b,i.y)),f.x),mix(hash(vec2(a,i.y+1.)),hash(vec2(b,i.y+1.)),f.x),f.y);}
float edge(vec2 p){p.y=max(p.y-MID,0.);return length(p)-R;}
float along(vec2 p){float y=p.y-MID;if(y<0.)return p.x<0.?(p.y+EYE)/LONG:1.-(p.y+EYE)/LONG;return (LEG+RUN*(3.14159-atan(y,p.x)))/LONG;}
float stars(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p)-.5;float h=hash(i+7.);vec2 o=vec2(hash(i+3.),hash(i+11.))-.5;float d=length(f-o*.7);return step(.72,h)*smoothstep(.11,0.,d)*(.55+.45*sin(t*1.7+h*60.));}
float stamp(vec2 p,vec4 h){vec2 d=p-h.xy;float c=cos(h.z),s=sin(h.z);d=vec2(c*d.x+s*d.y,c*d.y-s*d.x)/h.w+.5;if(d.x<0.||d.y<0.||d.x>1.||d.y>1.)return 0.;return texture2D(mark,vec2(d.x,1.-d.y)).a;}
vec3 sky(vec2 p){float y=abs(p.y);vec3 c=mix(vec3(.42,.10,.44),vec3(.13,.035,.26),smoothstep(0.,.75,y));c=mix(c,vec3(.045,.012,.115),smoothstep(.5,2.1,y));
 float m=noise(p*1.6+vec2(3.,t*.08))*noise(p*3.1-vec2(t*.05,1.));c+=rainbow(.76+.20*sin(p.x*1.1+p.y*.8))*m*.34*smoothstep(.05,.9,y);
 return c+(stars(p,6.)+.7*stars(p+4.,11.))*vec3(1.,.93,1.)*smoothstep(.1,.6,y);}
/* the rainbow door, on its own plane. rgb is light, a is how much it hides */
vec4 arch(vec2 p){float d=edge(p),a=along(p),h=clamp(d/W,0.,1.),lit=smoothstep(0.,.05,ran-a);
 float in_=smoothstep(0.,.012,d)*smoothstep(W,W-.012,d)*lit;
 float b=fract(h*7.),band=(floor(h*7.)+.5+.5*(smoothstep(.72,1.,b)-smoothstep(.28,0.,b)))/7.;
 vec3 c=rainbow(.80-band*.83);c*=.86+.22*sin(3.1416*b)+.26*(noise(vec2(a*26.-t*1.6,h*4.))-.5);c+=.16*smoothstep(.10,0.,abs(h-.86));
 float hot=exp(-abs(ran-a)*22.)*step(ran,1.03);c+=hot*vec3(.9,.8,.7);
 float out_=max(d-W,0.),deep=max(-d,0.);vec3 g=(rainbow(.95)*exp(-out_*5.5)*step(W*.5,d)+rainbow(.78)*exp(-deep*7.)*step(d,W*.5))*lit*(1.-in_)*(.42+.5*hot);
 return vec4(c*in_+g,in_);}
/* inside: the same shape, long, its walls a slow turning rainbow with light combed along it */
vec3 inside(vec2 p,float from){vec2 q=p;float s=R/max(abs(q.x),1e-4);if(q.y*s>MID){float a=dot(q,q),b=-q.y*MID,c=MID*MID-R*R;s=(-b+sqrt(max(b*b-a*c,0.)))/a;}if(q.y<0.)s=min(s,EYE/-q.y);
 vec2 w=q*s;float deep=max(s-from,0.),u=atan(w.x,w.y+.12)/6.2832,run=s+fly;
 vec3 c=rainbow(u+run*.11-t*.05);float comb=round_(vec2(u*44.,run*.22),44.)*.6+round_(vec2(u*110.,run*.34+5.),110.)*.4;
 c=mix(c,vec3(1.),.10);c*=.86+.30*comb;c+=pow(comb,5.)*.9;
 float far=1.-exp(-deep*.42);vec3 glow=mix(vec3(1.,.86,.96),vec3(1.,.985,.93),smoothstep(.4,1.,far));
 return mix(c,glow,far*.94);}
void main(){vec2 p=(gl_FragCoord.xy-.5*size)/unit;p.y+=bob;vec3 c;float a=1.;
 bool through=z<=.012;vec2 q=p*max(z,.012);
 if(!through){
  c=sky(p);bool wet=q.y<-EYE;
  if(p.y<0.){float s=EYE/-p.y;c=sky(vec2(p.x,-p.y))*.62;
   float x=p.x*s,r=.5*sin(x*9.+s*34.+t*2.2)+.5*sin(s*51.-x*14.-t*2.9);
   c+=vec3(.55,.2,.6)*.22*exp(p.y*7.);
   if(wet){q.y=-2.*EYE-q.y;q+=vec2(.016,.030)*r*smoothstep(0.,.25,q.y+EYE+.06);}
  }
  float d=edge(q);vec4 k=arch(q);
  float open=door*R*1.06,seam=smoothstep(open,open-.05*door-.004,abs(q.x))*smoothstep(0.,.02,door)*smoothstep(.006,-.006,d);
  vec3 light=seam>0.?inside(wet?vec2(q.x,q.y)/max(z,.012):p,z):vec3(0.);
  float spill=door*exp(-max(d,0.)*2.6)*.30;
  float dim=wet?.55*exp((q.y+EYE)*-.9)+.05:1.;
  c=mix(c,light,seam*dim);c=c*(1.-k.a*dim)+k.rgb*dim+spill*vec3(1.,.72,.95)*dim*(1.-seam);
  float e=abs(abs(q.x)-open);c+=vec3(1.,.95,.98)*exp(-e*26.)*step(d,0.)*sin(3.1416*door)*dim;
  if(say>0.&&abs(q.x)<.5&&abs(q.y-.1)<.5&&!wet){vec4 k=texture2D(word,vec2(q.x+.5,.6-q.y));c=mix(c,k.rgb,k.a*say);}
  if(wet)c=mix(c,vec3(1.),stamp(q,horse)*shown.x*.34);               // the horse in the water
  /* the page it came from is pink, and opens on the night from the middle out */
  float away=length(p)-night+.10*noise(p*5.+t),rim=smoothstep(-.62,-.04,away)*step(.001,night);
  c=mix(c,rainbow(.95+away*.55),rim*rim);c=mix(c,vec3(1.,.239,.604),smoothstep(-.10,.08,away));
  c=mix(c,vec3(1.),stamp(p,horse)*shown.x);
 }else c=inside(p,0.);
 if(map>0.){vec2 m=p*end;float d=edge(m);d=max(d,-(m.y+EYE)*.8)/end;
  float w=.05+.10*min(1.,.5/end);a=smoothstep(-w*.2,w,d);float in3=through?1.:smoothstep(.006,-.006,edge(p*z));a=mix(1.,a,in3*map);
  c+=in3*map*vec3(1.,.97,.95)*exp(-max(d,0.)*7.)*.8;c=mix(c,rainbow(.80-d*2.6),in3*map*.6*smoothstep(.34,.02,d)*smoothstep(0.,w,d));}
 float gone=stamp(p,lead)*shown.y*(through?1.:smoothstep(.006,-.006,edge(p*z)));                    // the horse again, ahead of us, out onto the map
 vec3 coat=mix(rainbow(p.x*2.+p.y*1.4+t*.3)*.75,vec3(.62,.30,.86),.35);
 c=clamp(min(c,1.)+(hash(gl_FragCoord.xy+t)-.5)/160.,0.,1.)*a;gone*=.94;gl_FragColor=vec4(mix(c,coat,gone),mix(a,1.,gone));}`;

  /* Sparks: off the rainbow as the horse runs, past us inside, and out on the map at the end. */
  const SPARK = `
attribute vec4 n;attribute float kind;uniform float unit,t,u,z,bob,fly,born,end;uniform vec2 size;uniform vec4 at[33];varying vec4 c;
${RAINBOW}
void main(){vec2 p=vec2(9.);float s=0.,a=0.;c=vec4(0.);
 if(kind<.5){float k=n.x,b=k*32.;int i=int(b);vec4 A=at[0];for(int j=0;j<33;j++)if(j==i)A=at[j];float age=t-A.w-n.w*.18;
  if(age>0.&&age<1.3&&A.w>0.){vec2 v=(vec2(n.y,n.z)-.5)*vec2(.62,.62)+vec2(-cos(A.z),-sin(A.z))*.24;p=A.xy+(n.zy-.5)*.2+v*age*(1.4-.5*age)-vec2(0.,.34*age*age);p/=max(z,.05);a=smoothstep(0.,.2,age)*pow(1.-age/1.3,1.4)*.8;s=(.032+.066*n.w*n.w)/max(z,.3);c=vec4(mix(rainbow(n.y+k),vec3(1.),.45),.15);}}
 else if(kind<1.5){float d=mod(n.x*5.-fly*1.25,5.)+.06;float w=n.y*6.2832,r=.16+.26*n.z;p=vec2(cos(w),sin(w)*1.15)*r/d;a=smoothstep(2.5,2.9,u)*(1.-smoothstep(3.7,4.1,u))*smoothstep(5.,3.4,d)*smoothstep(.06,.25,d);s=min(.022/d,.16)*(.5+n.w);c=vec4(vec3(1.),.35);}
 else{float b=3.75+n.w*.55,age=u-b;if(age>0.){float w=n.x*6.2832,r=.35+1.5*n.y;p=vec2(cos(w)*r*.9,sin(w)*r*1.5+.2)*(1.+.25*age)-vec2(-.04*sin(age*5.+n.z*9.),.30*age*age);a=smoothstep(0.,.14,age)*smoothstep(5.3-b,.35,age);s=.05+.10*n.z*n.z;c=vec4(rainbow(n.y*3.+n.z),1.);}}
 p.y-=bob;c*=1.;c=vec4(c.rgb*a,c.a*a);gl_PointSize=max(s*unit*2.,1.);gl_Position=vec4(p*unit/(size*.5),0.,a>.004?1.:0.);if(a<=.004)gl_Position=vec4(9.,9.,9.,1.);}`;
  const STAR = HEAD + 'varying vec4 c;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;float r=length(p),k=max(0.,1.-r);float s=k*k*.45+pow(max(0.,1.-pow(p.x,.5)-pow(p.y,.5)),.8)*2.2;gl_FragColor=c*min(s,1.);}';

  /* ---------- drawn by the graphics chip ---------- */
  function painter(canvas, any) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !any });
    if (!gl) return null;
    const make = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); return p; };
    const all = [make(VERT, FRAG), make(HEAD + SPARK, STAR)], fast = gl.getExtension('KHR_parallel_shader_compile');
    const where = p => { const c = {}; return k => c[k] === undefined ? c[k] = gl.getUniformLocation(p, k) : c[k]; };
    let U, V, still, dust, count = 0, A, N, K;
    const ready = () => {                                      // asks without holding the page up, where the phone can say
      if (U) return true;
      if (fast && !all.every(p => gl.getProgramParameter(p, fast.COMPLETION_STATUS_KHR))) return false;
      for (const p of all) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('portal: ' + (gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(p)));
      U = where(all[0]); V = where(all[1]); A = gl.getAttribLocation(all[0], 'a'); N = gl.getAttribLocation(all[1], 'n'); K = gl.getAttribLocation(all[1], 'kind');
      gl.bindBuffer(gl.ARRAY_BUFFER, still = gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const f = []; let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
      for (const [k, n] of [[0, 200], [1, 110], [2, 90]]) for (let i = 0; i < n; i++) { f.push(rnd(), rnd(), rnd(), rnd(), k); count++; }
      gl.bindBuffer(gl.ARRAY_BUFFER, dust = gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f), gl.STATIC_DRAW);
      const c = document.createElement('canvas'), g = c.getContext('2d'), d = (HORSE.match(/ d="([^"]+)"/) || [])[1]; c.width = c.height = 512; g.scale(8, 8); g.fillStyle = '#fff'; if (d) g.fill(new Path2D(d), 'evenodd');
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, word()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.useProgram(all[0]); gl.uniform1i(U('word'), 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return true;
    };
    /* where the horse was, and when, for the sparks */
    const at = new Float32Array(33 * 4); { let a = 0; for (let T = .8; T < 2.05; T += .004) while (a < 33 && ran(T) >= Math.max(a / 32, 1e-4)) { const [x, y, d] = along(a / 32); at.set([x, y, d, T], a++ * 4); } }
    return { ready, lost: () => gl.isContextLost(), done: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)), draw(s, unit) {
      const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (s.t < CLEAR + .1) {
        gl.useProgram(all[0]); gl.bindBuffer(gl.ARRAY_BUFFER, still); gl.enableVertexAttribArray(A); gl.vertexAttribPointer(A, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(U('size'), w, h); gl.uniform1f(U('unit'), unit); for (const k of ['t', 'night', 'ran', 'door', 'z', 'bob', 'fly', 'end', 'map', 'say']) gl.uniform1f(U(k), s[k]);
        gl.uniform4f(U('horse'), ...s.horse.slice(0, 4)); gl.uniform4f(U('lead'), ...s.lead.slice(0, 4)); gl.uniform2f(U('shown'), s.horse[4], s.lead[4]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(A);
      }
      gl.useProgram(all[1]); gl.bindBuffer(gl.ARRAY_BUFFER, dust); gl.enableVertexAttribArray(N); gl.enableVertexAttribArray(K); gl.vertexAttribPointer(N, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(K, 1, gl.FLOAT, false, 20, 16);
      gl.uniform2f(V('size'), w, h); gl.uniform1f(V('unit'), unit); for (const k of ['t', 'u', 'z', 'bob', 'fly']) gl.uniform1f(V(k), s[k]); gl.uniform4fv(V('at[0]'), at); gl.drawArrays(gl.POINTS, 0, count); gl.disableVertexAttribArray(N); gl.disableVertexAttribArray(K);
    } };
  }

  /* ---------- drawn flat, for when that can't be and the picture doesn't come: the same door in the same time ---------- */
  function flat(canvas) {
    const g = canvas.getContext('2d'); if (!g) return null;
    const path = r => { g.beginPath(); g.moveTo(-r, EYE); g.lineTo(-r, -MID); g.arc(0, -MID, r, Math.PI, 0); g.lineTo(r, EYE); }, hue = i => `hsl(${[338, 24, 46, 150, 186, 226, 276][i]} 95% 66%)`;
    const shape = (HORSE.match(/ d="([^"]+)"/) || [])[1], horse = shape && new Path2D(shape); let says = null;
    const stamp = ([x, y, dir, size, shown], coat = '#fff') => { if (!horse || shown <= 0) return; g.save(); g.globalAlpha = shown; g.translate(x, -y); g.rotate(-dir); g.scale(size / 64, size / 64); g.translate(-32, -32); g.fillStyle = coat; g.fill(horse, 'evenodd'); g.restore(); };
    return { ready: () => true, lost: () => false, draw(s, unit) {
      const w = canvas.width, h = canvas.height, far = Math.hypot(w, h) / unit; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); if (s.t > CLEAR) return;
      g.setTransform(unit, 0, 0, unit, w / 2, h / 2); g.fillStyle = '#ff3d9a'; g.fillRect(-far, -far, 2 * far, 2 * far);
      if (s.night > 0) { const n = g.createLinearGradient(0, -2, 0, 2); n.addColorStop(0, '#0c031d'); n.addColorStop(.5, '#5b1a68'); n.addColorStop(1, '#1a0833'); g.fillStyle = n; g.beginPath(); g.arc(0, 0, s.night, 0, 7); g.fill(); }
      const near = 1 / Math.max(s.z, .02); g.save(); g.scale(near, near);
      if (s.door > 0) { g.save(); if (R * near < far) { path(R); g.closePath(); g.clip(); } const l = g.createRadialGradient(0, 0, 0, 0, 0, 1.1); l.addColorStop(0, '#fffaf0'); l.addColorStop(.45, '#ffd0ec'); l.addColorStop(1, '#b9a2ff'); g.fillStyle = l; g.fillRect(-R * s.door, -2, 2 * R * s.door, 4);
        g.beginPath(); g.rect(-R * s.door, -2, 2 * R * s.door, 4); g.clip(); for (let i = 0; i < 28; i++) { const u = i / 28 * 6.2832, v = u + .2244, r = .06 / near, q = far / near * 1.1; g.fillStyle = `hsl(${(i * 360 / 28 + s.t * 30) % 360} 100% ${i % 2 ? 80 : 74}%)`; g.beginPath(); g.moveTo(r * Math.cos(u), r * Math.sin(u)); g.lineTo(q * Math.cos(u), q * Math.sin(u)); g.lineTo(q * Math.cos(v), q * Math.sin(v)); g.lineTo(r * Math.cos(v), r * Math.sin(v)); g.fill(); } g.restore(); }
      if (s.ran > 0 && R * near < far) for (let i = 0; i < 7; i++) { const r = R + W * (6.5 - i) / 7, long = 2 * LEG + Math.PI * r; path(r); g.lineWidth = W / 7 + .004; g.strokeStyle = hue(i); g.setLineDash(s.ran < 1 ? [long * s.ran, long * 2] : []); g.stroke(); } g.setLineDash([]); g.restore();
      if (s.say > 0) { g.save(); g.globalAlpha = s.say; g.drawImage(says ||= word(), -.5, -.6, 1, 1); g.restore(); }
      stamp(s.horse); if (s.map > 0) { g.save(); g.globalCompositeOperation = 'destination-out'; g.scale(1 / s.end, 1 / s.end); path(R); g.closePath(); g.fill(); g.restore(); } stamp(s.lead, '#9a5be0');
    } };
  }

  const sheet = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; return c; };
  function play(o) {
    const box = document.createElement('div'), calm = o.calm ?? still();
    box.id = 'portal'; box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;inset:0;z-index:3000;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#ff3d9a;color:#fff;touch-action:none;user-select:none;-webkit-user-select:none';
    /* The same picture in the same place as on the page before, until the first frame is there. */
    const d = (HORSE.match(/ d="([^"]+)"/) || [])[1] || ''; box.innerHTML = `<svg viewBox="0 0 64 64" style="width:60%;max-width:280px;max-height:80%"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;
    let canvas = sheet(), host = box, back = null; on = true; document.body.append(box);
    let over = false, frame = 0, last = 0, t = 0, r = 0, started = 0, scale = 1, slow = 0, stuck = 0, tried = false, late = 0, seen = [], leaving = false; const born = performance.now(), stop = setTimeout(finish, LAST);
    function finish() {
      if (over) return; over = true; on = false; clearTimeout(stop); cancelAnimationFrame(frame);
      removeEventListener('keydown', skip, true); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', finish);
      box.remove(); for (const f of waiting.splice(0)) try { f(); } catch (e) { console.error(e); }
    }
    /* A tap: straight to the map. */
    function skip(e) { if (e) { e.preventDefault(); e.stopPropagation(); } if (leaving || over) return; leaving = true; box.style.pointerEvents = 'none'; box.style.transition = 'opacity .25s linear'; box.style.opacity = '0'; setTimeout(finish, 260); }
    function hide() { if (document.hidden) finish(); }
    box.addEventListener('click', skip); addEventListener('keydown', skip, true); document.addEventListener('visibilitychange', hide); addEventListener('pagehide', finish);
    /* The moving picture, on a card. The pink around it gives way slowly, as its door opens on the map. */
    function picture() {
      if (over) return; back = document.createElement('div'); back.style.cssText = 'position:absolute;inset:0;background:#ff3d9a;transition:opacity 1s ease-in-out';
      host = document.createElement('div'); host.style.cssText = 'position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;border-radius:24px;aspect-ratio:3/5;width:min(86vw,51.6vh,468px)';
      host.append(...box.childNodes); box.append(back, host); box.style.background = 'none';
      const img = new Image(); let late = setTimeout(plain, COME); img.alt = ''; img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      function plain() { late = 0; img.onload = img.onerror = null; img.src = ''; if (over || leaving) return; art = flat(canvas = sheet()); is_flat = true; if (!art) { skip(); return; } frame = requestAnimationFrame(step); }
      img.onerror = () => { clearTimeout(late); plain(); };
      img.onload = () => { clearTimeout(late); if (over || leaving || !late) return; host.replaceChildren(img); setTimeout(() => { back.style.opacity = '0'; }, 1000 * (3 + WORD)); setTimeout(() => { box.style.pointerEvents = 'none'; }, 1000 * (CLEAR + SLOW - 1.15)); setTimeout(finish, 1000 * (END + SLOW - 1)); };
      img.src = FILM + (shows++ ? '&' + shows : '');            // a second time on one page: from its start again
    }
    let set = false; Promise.race([new Promise(r => setTimeout(r, 1000)), Promise.resolve(document.fonts && document.fonts.load(LETTERS, 'Lux')).catch(() => {})]).then(() => { set = true; });
    let art = null, is_flat = !!o.flat; if (calm && !o.flat && o.at === undefined) { picture(); return; }
    try { art = o.flat ? flat(canvas) : painter(canvas, o.any); } catch { /* the picture, then */ } if (!art) { if (o.flat) skip(); else picture(); return; }
    canvas.addEventListener('webglcontextlost', () => skip());
    function fit() {                                          // no more dots than the phone can draw in time
      const w = host.clientWidth, h = host.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.1e6 / (w * h))) * scale, W2 = Math.max(1, Math.round(w * sharp)), H2 = Math.max(1, Math.round(h * sharp));
      if (canvas.width !== W2 || canvas.height !== H2) { canvas.width = W2; canvas.height = H2; }
      return { unit: Math.min(w / 2, h / 2 / 1.16) * W2 / w, big: Math.min(.6 * w, 280, .8 * h) / Math.min(w / 2, h / 2 / 1.16) };
    }
    function step(now) {
      if (over) return; frame = requestAnimationFrame(step);
      try {
        if (art.lost()) { skip(); return; }
        if (leaving && !tried || !set || !art.ready()) return;
        /* How long the busiest picture takes, before any is shown. Too long for the graphics chip, or there is none and the processor plays it: the picture. */
        if (!tried) { tried = true; if (art.done) { let ms = 0; for (const k of [0, 1]) { const { unit, big } = fit(), t0 = performance.now(); art.draw(scene(2.7 + WORD + k / 9, big), unit); art.done(); ms = performance.now() - t0; } if (ms > 90 && !o.any) { cancelAnimationFrame(frame); picture(); return; } else if (!o.fixed) scale = clamp(Math.sqrt(16 / ms), .55, 1); } return; }
        const gap = last ? now - last : 16; last = now;
        /* It starts once the page has read its lists and drawn the map, or without them after three seconds. */
        if (!started) { const { unit, big } = fit(); art.draw(scene(0, big), unit); if (!canvas.isConnected) { host.replaceChildren(canvas); box.style.background = 'none'; } if (gap > 60 || document.readyState === 'loading') { if (performance.now() - born < HOLD) return; } started = now; return; }
        { const k = late > 700 ? gap : Math.min(gap, 50); late += gap - k; r += k / 1000; t = film(r); }       // a stumble holds the picture still, and it doesn't jump. All of them together cost less than a second
        if (gap > 400 && ++stuck > 3 && !o.fixed) { skip(); return; }                      // hopeless
        seen.push(gap); if (seen.length === 8) { const mid = seen.sort((a, b) => a - b)[4]; seen = []; if (mid > 22 && scale > .4 && !o.fixed) scale = Math.max(.4, scale * (mid > 40 ? .6 : .78)); else if (mid > 140 && ++slow > 1 && !o.fixed) { skip(); return; } }
        if (t >= END || (is_flat && t >= CLEAR)) { finish(); return; }
        if (back && t > 2.6 + WORD) back.style.opacity = '0';
        if (t >= CLEAR - .15) box.style.pointerEvents = 'none';
        const { unit, big } = fit(); art.draw(scene(t, big), unit);
      } catch (e) { console.error(e); finish(); }
    }
    if (o.at !== undefined) { const wait = () => { if (!set || !art.ready()) { setTimeout(wait, 20); return; } box.append(canvas); box.style.background = 'none'; box.firstChild.remove(); portal.show = t => { const { unit, big } = fit(); art.draw(scene(film(t), big), unit); }; portal.show(o.at); }; clearTimeout(stop); on = false; wait(); return; }   // the test's: one still picture
    frame = requestAnimationFrame(step);
  }

  return {
    get on() { return on; },
    next() { try { sessionStorage.setItem(KEY, '1'); } catch { /* no storage: straight to the map */ } },
    start(o) {
      try {
        let due = null; if (!o || !o.here) try { due = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* no storage */ }
        if (on || o === false || !(o || due)) return; if (!document.hidden) { play(o || {}); return; }
        on = true; const seen = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', seen); on = false; portal.start(o || {}); }; document.addEventListener('visibilitychange', seen);
      }
      catch (e) { console.error(e); on = false; const b = document.getElementById('portal'); if (b) b.remove(); for (const f of waiting.splice(0)) f(); }
    },
    over(f) { if (on) waiting.push(f); else f(); },
  };
})();
