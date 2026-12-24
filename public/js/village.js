// The Christmas village: another way for the TV to look (Settings > Look > TV design).
// Everyone who joins gets a house. The scenery is painted once onto canvases; after that only transforms and fades move,
// which is what keeps it smooth on a Fire TV stick. Everything is drawn on a 1920x1080 stage, scaled to fit the screen.
window.Village = (() => {
  const { esc } = Look;
  const TV = document.body.classList.contains('tv');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let root, tv, api, S = null, active = false, sel = 0, screenName = '', timers = [];
  const $ = (s) => root.querySelector(s);
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const nf = (n) => Math.round(n).toLocaleString('en-GB');

  const CAP = 'M4 30C2 12 28 6 60 10 100 0 140 8 180 6s90-6 130 4c30-2 46 8 44 22-4 12-18 8-24 4-8 10-24 8-30 0-10 6-22 6-30 0-12 12-30 10-36-2-20 6-40 4-54 0-10 10-26 8-32 0-14 6-30 4-40 0-8 12-28 10-34 0-12 6-24 6-30 0-8 8-20 6-24-4z';
  const cap = (cls = 'cap') => `<svg class="${cls}" viewBox="0 0 358 44" preserveAspectRatio="none"><path fill="#eef0fb" d="${CAP}"/></svg>`;
  const HTML = `<div id="fit"><div id="tv">
 <canvas id="skyDusk" class="layer" data-w="1920" data-h="1080" data-q=".5"></canvas>
 <canvas id="skyNight" class="layer" data-w="1920" data-h="1080" data-q=".5"></canvas>
 <canvas id="aurora" class="layer" data-w="2080" data-h="560" data-q=".25"></canvas>
 <div id="santa"></div><div id="fw"></div><div id="folkSky" class="folk"></div>
 <canvas id="far" class="layer pan" data-w="2200" data-y="380" data-h="840" data-q=".6"></canvas>
 <div id="crowdFar" class="folk pan"></div>
 <canvas id="mid" class="layer pan" data-w="2200" data-y="470" data-h="840" data-q=".75" style="transform-origin:50% 230px"></canvas>
 <div id="folkBack" class="folk pan"></div>
 <div id="dim" class="layer"></div>
 <canvas id="ground" class="layer pan" data-w="1920" data-y="700" data-h="1200" data-q=".5"></canvas>
 <div id="street" class="layer pan"><div id="crowdBack" class="folk"></div><div id="swag"></div><div id="tree"></div><div id="houses"></div><div id="crowdDoor" class="folk"></div><div id="gifts"></div><div id="things"></div></div>
 <div id="place" class="pan"></div>
 <div id="dest" class="pan"><h2></h2><div id="bill"><div class="leg" style="left:150px"></div><div class="leg" style="right:150px"></div><div class="pic"></div>${cap()}</div><p></p></div>
 <div id="count"><small>Starting in</small><b></b></div>
 <div id="board" class="pan"><div class="post" style="left:44px"></div><div class="post" style="right:44px"></div>
  <div class="face">${cap()}<b>Scan to move in</b><div id="qr"><img alt="QR code"><span aria-hidden="true">🎅</span></div><div class="url"></div><div class="wifi"></div></div></div>
 <div id="crowd" class="folk"></div>
 <div id="town" class="folk"></div>
 <div id="folkFront" class="folk"></div>
 <div class="fall snow"><div id="s2" style="--dx:-110px;animation-duration:14s"></div></div>
 ${TV ? '' : '<div class="fall snow"><div id="s1" style="--dx:-60px;animation-duration:26s"></div></div>'}
 <div class="fall rain"><div id="r1" style="--dx:-120px;animation-duration:1.5s"></div></div>
 <div id="race"><h2></h2><div id="lanes"></div><div id="restline"></div></div>
 <div id="fin"><h2></h2><p></p><div class="plaque" id="pl2"></div><div class="plaque" id="pl3"></div><div id="aw"></div><div id="finfoot"><span></span><button data-again tabindex="0">Back to the village</button></div></div>
 <div id="ui"><h1></h1><div id="wx"></div><div id="champ"></div></div>
 <div id="row"><div id="quiet">The village is quiet. Scan the code to move in.</div><div id="cards"></div><div id="foot"><span id="info"></span></div></div>
</div></div>`;

  // ---------------------------------------------------------------- painting (once)
  // Each canvas only covers the part that has something on it (y to h): on a TV stick, see-through pixels cost as much as painted ones.
  const C = (id) => {
    const e = $(id), w = +e.dataset.w, y = +e.dataset.y || 0, h = +e.dataset.h - y, q = TV ? +e.dataset.q : 1;
    e.width = w * q; e.height = h * q; e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.top = y + 'px';
    const c = e.getContext('2d', { alpha: !id.startsWith('#sky') }); c.scale(q, q); c.translate(0, -y); return c;
  };
  // On the TV after dark, paint the night into the hills once instead of blending a dark sheet over the whole screen every frame.
  let baked = false;
  const late = () => { const h = new Date().getHours(); return h >= 18 || h < 7; };
  function bake() {
    baked = true; root.classList.add('baked');
    for (const id of ['#skyNight', '#far', '#mid']) { const c = $(id).getContext('2d'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(11,16,56,.38)'; c.fillRect(0, 0, 2200, 1200); c.globalCompositeOperation = 'source-over'; }
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
function paintSky(id,stops,stars){const c=C(id),g=c.createLinearGradient(0,0,0,800);stops.forEach(([p,k])=>g.addColorStop(p,k));c.fillStyle=g;c.fillRect(0,0,1920,1080);
 for(let i=0;i<stars;i++){const y=Math.pow(rnd(),1.7)*520;c.globalAlpha=R(.35,1)*(1-y/620);c.fillStyle='#fff3d9';c.beginPath();c.arc(R(0,1920),y,R(.8,2.4),0,7);c.fill()}c.globalAlpha=1;
 const m=c.createRadialGradient(1270,170,40,1270,170,240);m.addColorStop(0,'rgba(255,238,200,.42)');m.addColorStop(1,'rgba(255,238,200,0)');c.fillStyle=m;c.fillRect(1000,0,540,430);
 c.fillStyle='#fff0cd';c.beginPath();c.arc(1270,170,56,0,7);c.fill();c.fillStyle='rgba(222,190,160,.45)';[[1250,155,13],[1288,188,9],[1282,146,6]].forEach(q=>{c.beginPath();c.arc(...q,0,7);c.fill()})}
const pine=(c,x,y,h,col,snow)=>{for(let i=0;i<4;i++){const t=y-h+h*.2*i,w=h*(.1+.075*i),b=t+h*.36;c.fillStyle=col;c.beginPath();c.moveTo(x,t);c.quadraticCurveTo(x+w*.35,b-h*.1,x+w,b);c.quadraticCurveTo(x,b+h*.05,x-w,b);c.quadraticCurveTo(x-w*.35,b-h*.1,x,t);c.fill();
 if(snow){c.fillStyle=snow;c.beginPath();c.moveTo(x,t);c.quadraticCurveTo(x+w*.3,t+h*.13,x+w*.62,t+h*.22);c.quadraticCurveTo(x+w*.1,t+h*.17,x-w*.12,t+h*.24);c.quadraticCurveTo(x-w*.2,t+h*.14,x,t);c.fill()}}};
const hill=(f)=>(c,col0,col1,top)=>{const g=c.createLinearGradient(0,top,0,1080);g.addColorStop(0,col0);g.addColorStop(1,col1);c.fillStyle=g;c.beginPath();c.moveTo(0,1080);for(let x=0;x<=2200;x+=10)c.lineTo(x,f(x));c.lineTo(2200,1080);c.fill()};
const tile=(w,h,d)=>{const k=document.createElement('canvas');k.width=w;k.height=h;d(k.getContext('2d'));return`url(${k.toDataURL()})`};
  function paintRain() { $('#r1').style.background=tile(440,1080,c=>{c.strokeStyle='#cfd8ff';c.lineWidth=2;for(let i=0;i<60;i++){c.globalAlpha=R(.2,.5);const x=R(8,430),y=R(0,1030);c.beginPath();c.moveTo(x,y);c.lineTo(x-5,y+45);c.stroke()}}); }
  function paint() {
paintSky('#skyDusk',[[0,'#1a1f52'],[.3,'#3b3478'],[.55,'#83508f'],[.75,'#d97b80'],[.92,'#f9b678']],110);
paintSky('#skyNight',[[0,'#070a26'],[.45,'#131a4b'],[.8,'#2b3473'],[1,'#4a4f8c']],260);
{const c=C('#far');const f=x=>520+Math.sin(x/170+1)*34+Math.sin(x/61)*13+Math.sin(x/420)*46;hill(f)(c,'#8f6fae','#6a5a9f',450);
 const f2=x=>598+Math.sin(x/230+2.2)*36+Math.sin(x/90)*9;hill(f2)(c,'#7b69ae','#575197',560);for(let i=0;i<95;i++){const x=R(0,2200);pine(c,x,f2(x)+10,R(34,70),'#4b4286')}
 /* far chapel */const x=560,y=f2(560)+8;c.fillStyle='#4b4286';c.fillRect(x,y-62,70,62);c.fillRect(x-24,y-96,30,96);c.beginPath();c.moveTo(x-30,y-94);c.lineTo(x-9,y-168);c.lineTo(x+12,y-94);c.fill();c.beginPath();c.moveTo(x-4,y-60);c.lineTo(x+34,y-96);c.lineTo(x+78,y-60);c.fill();c.fillStyle='#ffd27a';[[x-14,y-80,10,16],[x+18,y-44,10,20],[x+42,y-44,10,20]].forEach(q=>c.fillRect(...q))}
{const c=C('#mid');const f=x=>672+Math.sin(x/260+.6)*24+Math.sin(x/75)*6;hill(f)(c,'#a99bd3','#8a86c6',640);const xs=[...Array(58)].map(()=>R(0,2200)).sort((a,b)=>a-b);xs.forEach(x=>pine(c,x,f(x)+18,R(80,168),rnd()<.5?'#2f3b6e':'#38457c','#a9a6da'))}
{const c=C('#ground'),g=c.createLinearGradient(0,700,0,1200);g.addColorStop(0,'#cfcbee');g.addColorStop(.25,'#e4e3f8');g.addColorStop(1,'#c3c4ec');c.fillStyle=g;c.beginPath();c.moveTo(0,1200);for(let x=0;x<=1920;x+=10)c.lineTo(x,716+Math.sin(x/330)*9);c.lineTo(1920,1200);c.fill();
 c.fillStyle='rgba(120,116,190,.16)';for(let i=0;i<9;i++){c.beginPath();c.ellipse(R(0,1920),R(800,1060),R(140,330),R(7,16),0,0,7);c.fill()}
 /* the road: packed snow with tyre tracks and a kerb (the lobby lifts this picture by 45px) */
 c.fillStyle='rgba(96,90,160,.24)';c.beginPath();c.moveTo(0,846);c.quadraticCurveTo(960,838,1920,846);c.lineTo(1920,930);c.quadraticCurveTo(960,924,0,930);c.fill();c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=7;c.beginPath();c.moveTo(0,846);c.quadraticCurveTo(960,838,1920,846);c.stroke();
 c.lineWidth=5;c.strokeStyle='rgba(70,64,140,.2)';[868,884,906,920].forEach(y=>{c.beginPath();c.moveTo(0,y);for(let x=0;x<=1920;x+=60)c.lineTo(x,y+Math.sin(x/210+y)*2.5);c.stroke()})}
if (!TV) $('#s1').style.background=tile(550,1080,c=>{c.fillStyle='#fff';for(let i=0;i<44;i++){c.globalAlpha=R(.35,.75);c.beginPath();c.arc(R(6,544),R(6,1074),R(1.6,3.2),0,7);c.fill()}});
$('#s2').style.background=tile(733,1080,c=>{c.fillStyle='#fff';for(let i=0;i<24;i++){c.globalAlpha=R(.6,.95);c.beginPath();c.arc(R(8,725),R(8,1072),R(3.4,6),0,7);c.fill()}});
{const c=C('#aurora');c.globalCompositeOperation='lighter';[[250,'60,240,170',1],[190,'110,130,255',2.1],[320,'190,90,220',3.4]].forEach(([y0,col,ph])=>{for(let x=0;x<2080;x+=3){const y=y0+Math.sin(x/260+ph)*62+Math.sin(x/97+ph*2)*20,h=170+Math.sin(x/41+ph)*38+Math.sin(x/13)*16,k=(.5+.5*Math.sin(x/190+ph*3))*Math.min(1,x/300,(2080-x)/300);const g=c.createLinearGradient(0,y-h,0,y+26);g.addColorStop(0,`rgba(${col},0)`);g.addColorStop(.8,`rgba(${col},${.34*k})`);g.addColorStop(1,`rgba(${col},0)`);c.fillStyle=g;c.fillRect(x,y-h,4,h+26)}})}
  }
const deer=(x,c,nose)=>`<g transform="translate(${x} 14)" stroke="${c}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22 42Q38 48 54 40" stroke-width="20"/><path d="M56 38L68 20" stroke-width="12"/><path d="M68 18l15 5" stroke-width="10"/><path d="M66 12Q58 4 61-6M61 2l-9-3M71 11Q72 1 80-3M75 3l9 2" stroke-width="3.6"/><path d="M18 48L6 58 1 72M25 51l-5 13 7 10M54 48l12 9 13-3M58 44l15 4 9-9" stroke-width="5.4"/><path d="M12 36l-7-5" stroke-width="6"/>${nose?`<circle cx="90" cy="25" r="5" fill="#ff5148" stroke="none"/><circle cx="90" cy="25" r="11" fill="#ff5148" opacity=".3" stroke="none"/>`:''}</g>`;
const sled=(col,run,c,nose)=>`<svg viewBox="0 0 330 104"><path d="M112 52Q150 60 178 50T268 48" stroke="${run}" stroke-width="3" fill="none"/><path d="M8 34q0 44 34 44h50q20 0 22-34-10 10-26 8-34-2-46-10Q28 22 8 20z" fill="${col}"/><path d="M8 24q18 2 32 20" stroke="${run}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M12 96h86q24 0 24-18M38 78v18M82 78v18" stroke="${run}" stroke-width="6" fill="none" stroke-linecap="round"/>${deer(150,c)}${deer(236,c,nose)}</svg>`;
  let burstUrls = null;
  const burstImages = () => burstUrls || (burstUrls = [['#ffe9a8','#ffb63d'],['#ffd0dc','#ff5d80'],['#c9f7ff','#49b8ff'],['#d9ffd2','#54d68a']].map(([a,b])=>{const k=document.createElement('canvas');k.width=k.height=520;const c=k.getContext('2d');c.lineCap='round';for(let ring=0;ring<3;ring++){const n=[34,24,14][ring],R0=[245,170,95][ring];for(let i=0;i<n;i++){const t=i/n*6.283+ring*.1,q=R0*R(.86,1),X=260+Math.cos(t)*q,Y=260+Math.sin(t)*q;const g=c.createLinearGradient(260+Math.cos(t)*q*.45,260+Math.sin(t)*q*.45,X,Y);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,b);c.strokeStyle=g;c.lineWidth=4.5-ring;c.beginPath();c.moveTo(260+Math.cos(t)*q*.45,260+Math.sin(t)*q*.45);c.lineTo(X,Y);c.stroke();c.fillStyle=a;c.beginPath();c.arc(X,Y,5.5-ring,0,7);c.fill()}}return k.toDataURL()}));
  function paintFireworks() {
    const cols = burstImages();
    $('#fw').innerHTML=[[60,120,0],[1360,60,.5],[420,-60,1.1],[1040,-90,1.6],[-90,330,2],[1480,340,2.5],[700,60,2.9]].map(([x,y,d],i)=>`<img alt="" src="${cols[i%4]}" style="left:${x}px;top:${y}px;animation-delay:${d+.9}s">`).join('')
  }
  // Twinkling lights sit in two pictures of their own, so fading them never means redrawing what's behind.
  const svgs = (box, base, a, b) => { const [, y, w, h] = box.split(' '); return [['', base], ['a', a], ['b', b]].map(([c, x]) => `<svg ${c && `class="${c}"`} viewBox="${box}" style="position:absolute;left:0;top:${y}px;width:${w}px;height:${h}px;overflow:visible">${x}</svg>`).join(''); };
  function drawTree() {
{let s='<ellipse cx="160" cy="432" rx="120" ry="14" fill="#6f68a8" opacity=".35"/><path d="M142 380h36v50h-36z" fill="#4a2d22"/>',a='',b='';const tiers=[[16,150,62],[88,232,88],[164,316,116],[244,398,142]];
 tiers.reverse().forEach(([t,bm,w])=>{s+=`<path fill="#1f5a4c" d="M160 ${t}Q${160+w*.35} ${bm-46} ${160+w} ${bm}Q${160+w*.72} ${bm+16} ${160+w*.45} ${bm+3}Q${160+w*.2} ${bm+20} 160 ${bm+5}Q${160-w*.2} ${bm+20} ${160-w*.45} ${bm+3}Q${160-w*.72} ${bm+16} ${160-w} ${bm}Q${160-w*.35} ${bm-46} 160 ${t}z"/><path fill="#17463f" d="M160 ${t}Q${160+w*.35} ${bm-46} ${160+w} ${bm}Q${160+w*.72} ${bm+16} ${160+w*.45} ${bm+3}Q${160+w*.3} ${bm-50} 160 ${t}z"/><path fill="none" stroke="#eef0fb" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="M${160-w+3} ${bm-1}Q${160-w*.72} ${bm+13} ${160-w*.45} ${bm}Q${160-w*.2} ${bm+17} 160 ${bm+2}Q${160+w*.2} ${bm+17} ${160+w*.45} ${bm}Q${160+w*.72} ${bm+13} ${160+w-3} ${bm-1}"/>`;
 const n=Math.round(w/17);for(let i=0;i<=n;i++){const u=i/n*2-1,x=160+u*w*.7,y=bm-26+(1-u*u)*18,col=['#ffcf6b','#ff7d6e','#8fd6ff','#fff4df'][(i+bm)%4],m=`<circle cx="${x}" cy="${y}" r="11" fill="${col}" opacity=".28"/><circle cx="${x}" cy="${y}" r="5.5" fill="${col}"/>`;i%2?a+=m:b+=m}});
 $('#tree').innerHTML=svgs('0 0 320 450', s+'<path fill="#ffcf6b" d="M160-18l9 21 23 2-17 15 5 22-20-12-20 12 5-22-17-15 23-2z"/>', a, b)}
  }

  // ---------------------------------------------------------------- houses
const PAL=[['#c4574f','#5b2f4c','#2f6b5b'],['#e0a354','#6a3c4a','#a33a44'],['#4f8a8b','#38406f','#e6b35a'],['#d98b7d','#4d3768','#3c5f8f'],['#7d79b8','#403463','#d98b52'],['#e8d3b0','#81413f','#38645c']];
const win=(x,y,w,h)=>[`<rect x="${x-4}" y="${y-4}" width="${w+8}" height="${h+8}" rx="3" fill="#fff4df"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#2d2a55"/>`,`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffd27a"/><rect x="${x}" y="${y+h*.55}" width="${w}" height="${h*.45}" fill="#ffb454"/>`,`<path d="M${x+w/2} ${y}v${h}M${x} ${y+h*.48}h${w}" stroke="#fff4df" stroke-width="4"/><path d="M${x-8} ${y+h+7}q${w/2+8}-9 ${w+16} 0v5h-${w+16}z" fill="#eef0fb"/>`];
const door=(x,y,col)=>`<path d="M${x-5} 300v-${300-y}q0-22 23-22t23 22v${300-y}z" fill="#fff4df"/><path d="M${x} 300v-${298-y}q0-18 18-18t18 18v${298-y}z" fill="${col}"/><circle cx="${x+18}" cy="${y+18}" r="9" fill="none" stroke="#2f7a55" stroke-width="6"/><circle cx="${x+18}" cy="${y+27}" r="3.5" fill="#e2453f"/><circle cx="${x+30}" cy="${y+46}" r="2.6" fill="#ffcf6b"/>`;
const T=[ // [body, roof, windows, door x/y, face x/y, chimney x/y, top of roof]
 {b:'M22 150H178V300H22z M22 152L100 62l78 90z',r:'M6 164L100 52l94 112-14 10L100 78 20 174z',s:'M100 46L4 160q-4 12 8 12 8 0 12-10 8 8 16-6 10 4 16-10l44-50 44 50q8 14 16 8 8 16 16 8 4 12 12 10 12-2 6-14z',w:[[36,196,34,42],[130,196,34,42]],d:[82,238],f:[70,112],c:[138,62],t:46},
 {b:'M34 118H166V300H34z M34 120V96H56V72H78V50H122V72H144V96H166V120z',r:'M28 100h28V76h22V54h44v22h22v24h28v-12h-20V64h-22V40H70v24H48v24H28z',s:'M66 42q4-14 34-13t34 13q0 8-34 6-34 2-34-6zM44 66q2-9 14-8 12 0 12 8zM130 66q0-8 12-8t14 8zM24 90q2-9 12-9t12 9zM152 90q0-9 12-9t12 9z',w:[[50,150,32,36],[118,150,32,36],[50,216,28,40],[122,216,28,40]],d:[82,238],f:[70,72],c:null,t:30},
 {b:'M14 186H186V300H14z M66 190V140L100 106l34 34V190z',r:'M0 198L38 128H162L200 198z',s:'M38 122H162q10 0 15 10l22 54q4 12-8 12-8 0-12-8-10 10-20 0-10 8-22 2l-37-44-37 44q-12 6-22-2-10 10-20 0-4 8-12 8-12 0-8-12l22-54q5-10 15-10z',dorm:'M72 196V154L100 124l28 30V196z',w:[[30,220,38,40],[132,220,38,40]],d:[82,244],f:[70,148],c:[146,96],t:110}];
function house(i,p){const t=T[i%3],[wall,roof,dc]=PAL[i%6];let sill='',lit='',bars='';t.w.forEach(w=>{const q=win(...w);sill+=q[0];lit+=q[1];bars+=q[2]});const[fx,fy]=t.f;
 const ch=t.c?`<path d="M${t.c[0]} ${t.c[1]}h28v70h-28z" fill="#8a4a48"/><path d="M${t.c[0]-5} ${t.c[1]+2}q2-14 19-14t19 14q-3 7-19 6-16 1-19-6z" fill="#eef0fb"/>`:'';
 const star=p.wins?`<g transform="translate(100 ${t.t-14})"><circle r="38" fill="#ffcf6b" opacity=".22"/><path fill="#ffcf6b" d="M0-26l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z"/></g>`:'';
 return`<div class="rise" style="--roof:${t.t}px"><svg viewBox="0 0 200 360"><g class="lit"><ellipse cx="100" cy="312" rx="112" ry="24" fill="#ffcf8a" opacity=".5"/></g>${ch}<path d="${t.b}" fill="${wall}"/><path d="M100 300V${t.t+44}l${i%3==1?'22 0V72H144V96H166V300z':i%3==2?'0 90H186V300z':'78 90V300z'}" fill="#231a48" opacity=".17"/><path d="${t.r}" fill="${roof}"/>${t.dorm?`<path d="${t.dorm}" fill="${wall}"/>`:''}<path d="${t.s}" fill="#eef0fb"/>${sill}<circle cx="${fx+30}" cy="${fy+30}" r="33" fill="#fff4df"/><circle cx="${fx+30}" cy="${fy+30}" r="28" fill="#2d2a55"/><g class="lit">${lit}<circle cx="${fx+30}" cy="${fy+30}" r="28" fill="#ffc766"/></g>${bars}${door(t.d[0],t.d[1],dc)}${p.decor||''}<path d="M4 302q18-12 38-5 14-7 30 0h56q16-7 30 0 20-7 38 5 0 7-96 7T4 302z" fill="#f4f4fd"/>${star}</svg><div class="face1" style="left:${fx}px;top:${fy}px">${p.a}</div>${t.c?`<div class="puff" style="left:${t.c[0]+2}px;top:${t.c[1]-32}px"></div><div class="puff" style="left:${t.c[0]+2}px;top:${t.c[1]-32}px"></div>`:''}<div class="plate"><em>${p.n}</em>${p.wins?`<i>★${p.wins}</i>`:''}</div></div>`}

  // Every right answer adds a light to your house, and the garden fills up as you go. It stays up until the next game.
  const BULBS = ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'];
  const bulb = (x, y, i, r = 5.5) => `<circle cx="${x}" cy="${y}" r="${r * 2}" fill="${BULBS[i % 4]}" opacity=".28"/><circle cx="${x}" cy="${y}" r="${r}" fill="${BULBS[i % 4]}"/>`;
  // n lights spread along a line of points
  function string(pts, n, max, r) {
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), len = seg.reduce((a, b) => a + b, 0);
    let out = '';
    for (let i = 0; i < Math.min(n, max); i++) {
      let d = len * (i + .5) / max, k = 0;
      while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
      const t = d / seg[k];
      out += bulb((pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t).toFixed(1), (pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t).toFixed(1), i, r);
    }
    return out;
  }
  const EAVES = [[[12, 172], [100, 70], [188, 172]], [[30, 108], [62, 84], [84, 62], [116, 62], [138, 84], [170, 108]], [[8, 204], [44, 142], [156, 142], [192, 204]]];
  const cane = (x, f) => `<g transform="translate(${x} 0) scale(${f} 1)"><path d="M0 302V262q0-13 11-13t11 11" fill="none" stroke="#fff4df" stroke-width="8" stroke-linecap="round"/><path d="M0 302V262q0-13 11-13t11 11" fill="none" stroke="#d8443f" stroke-width="8" stroke-dasharray="7 8"/></g>`;
  function decorate(type, right, total) {
    if (!right) return '';
    const f = right / Math.max(total, 4);
    return string(EAVES[type], right, 14)
      + (f >= .2 ? cane(64, -1) + cane(136, 1) : '')
      + (f >= .35 ? '<g transform="translate(14 0)"><circle cx="0" cy="286" r="19" fill="#fff"/><circle cx="0" cy="258" r="13" fill="#fff"/><path d="M-9 247h18v-13H-9z" fill="#2b2140"/><path d="M-14 248h28" stroke="#2b2140" stroke-width="4" stroke-linecap="round"/><path d="M-11 268q11 6 22 0" stroke="#d8443f" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="-4" cy="256" r="2" fill="#2b2140"/><circle cx="5" cy="256" r="2" fill="#2b2140"/><path d="M0 260l11 3-11 2z" fill="#f08a34"/></g>' : '')
      + (f >= .5 ? `<g transform="translate(186 0)"><path d="M0 226l24 42h-10l16 32h-60l16-32h-10z" fill="#1f5a4c"/>${bulb(-4, 256, 0, 3.5)}${bulb(7, 272, 1, 3.5)}${bulb(-11, 282, 2, 3.5)}${bulb(10, 291, 3, 3.5)}<circle cx="0" cy="224" r="6" fill="#ffcf6b"/></g>` : '')
      + (f >= .7 ? string([[74, 300], [74, 236], [100, 212], [126, 236], [126, 300]], 11, 11, 4) : '');
  }
  const here = []; // { id, i, el, gift, p, x }
  let built = 0;
  // Everyone gets the same width of street. With more people the houses shrink, but the names never do:
  // they take turns on two levels instead, so they can always be read from the sofa.
  let zoom = 1;
  const BASE = 700; // the houses stand on this line, with the road in front of them
  const MX = 745; // the tree stands here, so the whole street fits to the left of the signpost
  function layout() {
    const n = here.length, per = Math.max(3, Math.ceil(n / 2)), slot = Math.min(200, 575 / per), k = zoom = Math.min(1, slot / 182);
    here.forEach((h, i) => {
      const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = MX + side * (125 + slot * (j + .5));
      h.x = x;
      h.el.style.transform = `translate(${x - 100 * k}px,${BASE - 300 * k}px) scale(${k})`;
      const levels = per > 4 ? 3 : 2, low = j % levels, plate = h.el.querySelector('.plate');
      plate.style.maxWidth = (slot * levels - 12) + 'px';
      plate.classList.toggle('bare', per > 6);
      const half = plate.offsetWidth / 2, nudge = Math.max(0, 20 - (x - half)) - Math.max(0, x + half - 1440); // keep the end ones on screen
      plate.style.transform = `translate(-50%,0) translate(${nudge / k}px,${low * 39 / k}px) scale(${1 / k})`;
      h.el.style.zIndex = low + 1;
    });
    $('#quiet').style.opacity = n ? 0 : 1;
    swag(k);
  }
function swag(k){let a='',b='',line='',c=0;const top=here.map((h,i)=>({x:h.x,y:BASE-300*k+(T[h.i%3].t+6)*k}));
 [-1,1].forEach(side=>{const pts=[{x:MX,y:433},...top.filter(q=>(q.x-MX)*side>0).sort((m,n)=>(m.x-n.x)*side)];for(let i=1;i<pts.length;i++){const m=pts[i-1],n=pts[i],cx=(m.x+n.x)/2,cy=Math.max(m.y,n.y)+(i==1?34:52);line+=`M${m.x} ${m.y}Q${cx} ${cy} ${n.x} ${n.y}`;const N=Math.max(4,Math.round(Math.abs(n.x-m.x)/30));for(let j=1;j<N;j++){const t=j/N,u=1-t,x=u*u*m.x+2*u*t*cx+t*t*n.x,y=u*u*m.y+2*u*t*cy+t*t*n.y+7,col=['#ffcf6b','#ff7d6e','#8fe0b0','#8fd6ff'][c++%4],g=`<circle cx="${x}" cy="${y}" r="13" fill="${col}" opacity=".25"/><circle cx="${x}" cy="${y}" r="6" fill="${col}"/>`;c%2?a+=g:b+=g}}});
 $('#swag').innerHTML=svgs('0 380 1480 340',`<path d="${line}" stroke="#1c1840" stroke-width="3" fill="none"/>`,a,b)}
const GX=[[848,742],[1032,744],[890,756],[990,758],[938,764],[812,760],[1072,762],[866,772],[1012,774],[958,778]];
function gift(g,i){if(!GX[g])return null;const[x,y]=GX[g],[c1,,c2]=PAL[i%6],d=document.createElement('div');d.className='gift';d.style.cssText=`left:${x-960+MX}px;top:${y-88}px`;d.innerHTML=`<svg viewBox="0 0 44 44" width="44" height="44" overflow="visible"><path d="M3 14h38v30H3z" fill="${c1}"/><path d="M0 8h44v10H0z" fill="${c1}"/><path d="M0 18h44v4H0z" fill="#231a48" opacity=".25"/><path d="M18 8h8v36h-8z" fill="${c2}"/><path d="M22 8Q6 4 10-4 18-8 22 8 26-8 34-4 38 4 22 8z" fill="none" stroke="${c2}" stroke-width="5"/></svg>`;$('#gifts').append(d);return d}

  function syncHouses() {
    const wins = new Map(((S.fame && S.fame.top) || []).map((f) => [f.name, f.wins]));
    let moved = false;
    for (let i = here.length - 1; i >= 0; i--) {
      if (S.players.some((p) => p.id === here[i].id)) continue;
      const h = here.splice(i, 1)[0];
      h.el.classList.add('gone'); if (h.gift) h.gift.remove();
      setTimeout(() => h.el.remove(), 500);
      moved = true;
    }
    for (const p of S.players) {
      let h = here.find((x) => x.id === p.id);
      const w = wins.get(p.name) || (h && !S.fame ? h.wins : 0) || 0, right = S.phase === 'lobby' && !p.correctCount ? 0 : p.correctCount || 0, sig = [p.name, p.avatar, w, right].join('|');
      if (!h) {
        const el = document.createElement('div');
        el.className = 'house'; el.style.transition = 'none';
        if (!TV) { el.title = `Remove ${p.name}`; el.onclick = () => S.phase === 'lobby' && confirm(`Remove ${p.name} from the game?`) && api.emit('host:kick', { id: p.id }); }
        $('#houses').append(el);
        h = { id: p.id, i: built++, el, sig: '' };
        const used = new Set(here.map((x) => x.g)); let g = 0; while (used.has(g)) g++;
        h.g = g; h.gift = gift(g, h.i);
        here.push(h); moved = true;
      }
      if (h.sig !== sig) { h.el.innerHTML = house(h.i, { n: esc(p.name), a: esc(p.avatar), wins: w, decor: decorate(h.i % 3, right, S.total) }); if (h.sig) h.el.classList.add('built'); h.sig = sig; h.wins = w; moved = true; }
      h.p = p;
      h.el.classList.toggle('off', !p.connected);
    }
    if (moved) { clearTimeout(settle); settle = setTimeout(() => root.querySelectorAll('.house, .gift').forEach((e) => e.classList.add('set')), 2600); // built: stop holding its animations
      layout(); root.offsetWidth; here.forEach((h) => { h.el.style.transition = ''; }); }
    return moved;
  }

  // ---------------------------------------------------------------- the menu
  const ART = [
    `<path fill="#1d6a6b" d="M0 0h268v134H0z"/><path d="M134 66L60-20H110zM134 66L170-20h50zM134 66L290 0v50zM134 66L-20 10v44z" fill="#2b8582"/><g transform="rotate(-9 134 84)"><path d="M88 62h92v46H88z" fill="#d8443f"/><path d="M88 62L44 52l10 12-12 10 12 11-12 11 12 9-10 12 44-9zM180 62l44-10-10 12 12 10-12 11 12 11-12 9 10 12-44-9z" fill="#ffcf6b"/><path d="M104 62h13v46h-13zM151 62h13v46h-13z" fill="#fff4df"/></g><path d="M60 26l5 11 12 1-9 8 3 12-11-6-10 6 3-12-9-8 12-1z" fill="#ffcf6b"/><circle cx="206" cy="30" r="8" fill="#ff9d7a"/><circle cx="134" cy="22" r="6" fill="#fff4df"/><path d="M168 18l14 7-13 9z" fill="#8fd6ff"/><path d="M90 20h11v11H90z" fill="#ff9d7a" transform="rotate(20 95 25)"/>`,
    `<path fill="#255d4c" d="M0 0h268v134H0z"/><path d="M0 0h268v10q-22 14-45 0-22 16-45 0-22 14-44 0-22 16-45 0-22 14-44 0Q22 24 0 10z" fill="#174337"/><path d="M62 0V40" stroke="#fff4df" stroke-width="2.5"/><rect x="56" y="33" width="12" height="9" fill="#ffcf6b"/><circle cx="62" cy="64" r="24" fill="#ffcf6b"/><path d="M47.6 59.2q2.4000000000000004-9.600000000000001 12-12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><path d="M206 0V34" stroke="#fff4df" stroke-width="2.5"/><rect x="200" y="27" width="12" height="9" fill="#ffcf6b"/><circle cx="206" cy="58" r="24" fill="#8fd6ff"/><path d="M191.6 53.2q2.4000000000000004-9.600000000000001 12-12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><path d="M134 0V37" stroke="#fff4df" stroke-width="2.5"/><rect x="128" y="30" width="12" height="9" fill="#ffcf6b"/><circle cx="134" cy="78" r="41" fill="#d8443f"/><path d="M109.4 69.8q4.1000000000000005-16.400000000000002 20.5-20.5" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><text x="134" y="99" text-anchor="middle" font-family="Mountains of Christmas, serif" font-weight="700" font-size="66" fill="#fff4df">?</text>`,
    `<path fill="#63306b" d="M0 0h268v134H0z"/><path d="M0 40q134-26 268 0M0 60q134-26 268 0M0 80q134-26 268 0M0 100q134-26 268 0" stroke="#a066a4" stroke-width="3" fill="none"/><path d="M31 96q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ffcf6b"/><circle cx="48" cy="99" r="5" fill="#ffcf6b"/><path d="M63 92V40" stroke="#ffcf6b" stroke-width="4"/><path d="M91 74q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#fff4df"/><circle cx="108" cy="77" r="5" fill="#fff4df"/><path d="M123 70V18" stroke="#fff4df" stroke-width="4"/><path d="M149 90q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ff9d7a"/><circle cx="166" cy="93" r="5" fill="#ff9d7a"/><path d="M181 86V34" stroke="#ff9d7a" stroke-width="4"/><path d="M205 68q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ffcf6b"/><circle cx="222" cy="71" r="5" fill="#ffcf6b"/><path d="M237 64V12" stroke="#ffcf6b" stroke-width="4"/>`,
    `<path fill="#c98434" d="M0 0h268v134H0z"/><path d="M0 24q134 24 268 0" stroke="#fff4df" stroke-width="3" fill="none"/><g transform="translate(54 34) rotate(-6)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#4f8a8b"/><path d="M-17 52q2-19 17-19t17 19z" fill="#1f3f4a"/><circle cy="23" r="10" fill="#1f3f4a"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g><g transform="translate(134 38) rotate(3)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#d8443f"/><path d="M-17 52q2-19 17-19t17 19z" fill="#651d2e"/><circle cy="23" r="10" fill="#651d2e"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g><g transform="translate(214 33) rotate(7)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#63306b"/><path d="M-17 52q2-19 17-19t17 19z" fill="#331640"/><circle cy="23" r="10" fill="#331640"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g>`,
    `<path fill="#31508f" d="M0 0h268v134H0z"/><path d="M0 22q134 30 268 0M0 76q134 30 268 0" stroke="#fff4df" stroke-width="3" fill="none"/><g transform="translate(16 26)"><path d="M0 0h13v32H0z" fill="#2446a0"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#d8343a"/></g><g transform="translate(76 33)"><path d="M0 0h39v32H0z" fill="#fff"/><circle cx="19" cy="16" r="9" fill="#d8343a"/></g><g transform="translate(150 33)"><path d="M0 0h13v32H0z" fill="#2c8a53"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#f08a34"/></g><g transform="translate(212 26)"><path d="M0 0h39v32H0z" fill="#1f62a8"/><path d="M11 0h7v32h-7zM0 12h39v7H0z" fill="#ffcf3d"/></g><g transform="translate(36 83)"><path d="M0 0h39v32H0z" fill="#d8343a"/><path d="M11 0h7v32h-7zM0 12h39v7H0z" fill="#fff"/></g><g transform="translate(112 87)"><path d="M0 0h13v32H0z" fill="#2c8a53"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#d8343a"/></g><g transform="translate(190 83)"><path d="M0 0h39v32H0z" fill="#fff"/><path d="M0 0h39v16H0z" fill="#d8343a"/></g>`,
    `<path fill="#a8374a" d="M0 0h268v134H0z"/><g transform="translate(58 78) rotate(-10)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#ffcf6b"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><circle cy="10" r="14" fill="#a8374a"/><circle cy="10" r="6" fill="#ffcf6b"/></g><g transform="translate(134 80) rotate(4)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#fff4df"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><path d="M-15 24L0-8l15 32z" fill="#255d4c"/></g><g transform="translate(210 78) rotate(11)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#8fd6ff"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><path d="M-14-4h12v12h-12zM2-4h12v12H2zM-14 12h12v12h-12zM2 12h12v12H2z" fill="#31508f"/></g>`,
    `<path fill="#403463" d="M0 0h268v134H0z"/><path d="M52 36h164M52 67h164M52 98h164" stroke="#7d79b8" stroke-width="7" stroke-linecap="round"/><circle cx="92" cy="36" r="15" fill="#ffcf6b"/><circle cx="172" cy="67" r="15" fill="#ff7d6e"/><circle cx="118" cy="98" r="15" fill="#8fe0b0"/>`];
  const flagsOnly = (st) => { const p = st.picturePacks || []; return p.length > 0 && p.every((id) => id.startsWith('flags-of-')); };
  const packNames = (st) => S.packs.filter((p) => (st.selectedPacks || []).includes(p.id)).map((p) => p.name);
  const list2 = (a) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'No question packs ticked yet');
  const CARDS = [
    { key: 'quiz', n: 'Quiz', art: 1, go: () => api.start(), info: (st) => `${list2(packNames(st))}. ${st.questionCount} questions` },
    { key: 'mix', n: 'Party mix', art: 0, go: () => api.start('mix'), info: (st) => `Questions, songs, pictures and logos, all shuffled together. ${st.questionCount} questions` },
    { key: 'music', n: 'Music', art: 2, go: () => api.openPicker('music'), info: () => 'Name that tune. Choose your decades next' },
    { key: 'pictures', n: 'Pictures', art: 3, go: () => api.openPicker('faces'), info: () => 'Whose face is this? Choose who to include next' },
    { key: 'flags', n: 'Flags', art: 4, go: () => api.openPicker('flags'), info: () => 'Every flag in the world. Choose your continents next' },
    { key: 'logos', n: 'Logos', art: 5, go: () => api.openPicker('logos'), info: () => 'Whose logo is this? Choose the categories next' },
    { key: 'settings', n: 'Settings', art: 6, go: () => api.openSettings(), info: () => 'Questions, voice, music, weather and how it all looks' },
  ];
  const art = (i) => `<svg viewBox="0 0 268 134" preserveAspectRatio="xMidYMid slice">${ART[i]}</svg>`;
  function pick(i) {
    sel = (i + CARDS.length) % CARDS.length;
    root.querySelectorAll('.card').forEach((c, j) => c.classList.toggle('on', j === sel));
    if (S) $('#info').textContent = CARDS[sel].info(S.settings);
  }
  const press = () => { if (visiting) goHome(); CARDS[sel].go(); };
  const blocked = () => document.querySelector('.settings-modal, #start');
  const holdFocus = () => { if (TV && active && screenName === 'lobby' && !blocked()) { const c = root.querySelectorAll('.card')[sel]; if (document.activeElement !== c) c.focus({ preventScroll: true }); } };

  // ---------------------------------------------------------------- lobby
  function sleeps() {
    const d = new Date();
    if (d.getMonth() !== 11 || d.getDate() > 25) return '';
    const n = 25 - d.getDate();
    return n === 0 ? 'Merry Christmas!' : n === 1 ? 'One more sleep!' : `${n} sleeps to go`;
  }
  let titleSig = '', settle = 0;
  function lobby() {
    const st = S.settings, w = S.weather;
    const h1 = $('h1'), sig = st.title + st.headingFont, scan = $('#board b');
    if (scan.dataset.f !== st.headingFont) { scan.dataset.f = st.headingFont; const go = () => { scan.style.fontSize = ''; let f = parseFloat(getComputedStyle(scan).fontSize); while (f > 30 && scan.scrollWidth > scan.clientWidth) scan.style.fontSize = --f + 'px'; }; go(); if (document.fonts) document.fonts.load(`700 40px ${JSON.stringify(st.headingFont)}`).then(go, () => {}); }
    if (titleSig !== sig) {
      titleSig = sig; h1.textContent = st.title;
      const fitTitle = () => { let f = 124; do { f -= 4; h1.style.fontSize = f + 'px'; } while (f > 52 && (h1.offsetHeight > 250 || h1.scrollWidth > h1.clientWidth)); };
      fitTitle(); if (document.fonts) document.fonts.ready.then(fitTitle);
    }
    const wx = w && w.icon ? `${w.text}, ${w.temp}°C in ${w.place}` : '';
    if (!visiting) $('#wx').textContent = [wx, sleeps()].filter(Boolean).join('. ');
    const top = S.fame && S.fame.top[0];
    $('#champ').textContent = top ? `Reigning champion: ${top.name}, ${top.wins} ${top.wins === 1 ? 'win' : 'wins'}` : '';
    const img = $('#qr img');
    if (S.qr && img.src !== S.qr) img.src = S.qr;
    $('#board .url').textContent = S.joinUrl.replace(/^http:\/\//, '');
    $('#board .wifi').textContent = S.wifi ? `Wi-Fi: ${S.wifi}` : 'On the home Wi-Fi';
    $('#info').textContent = CARDS[sel].info(st);
    if (syncHouses()) { quietSince = Date.now(); if (visiting) goHome(); if (window.Town) Town.react('join'); if (window.Crowd && here.length) Crowd.greet(here[here.length - 1].p.name); }
    holdFocus();
  }
  function sky() {
    const st = S.settings, text = (S.weather && S.weather.text) || '';
    const rain = /rain|drizzle|shower|storm|thunder/i.test(text) && !/snow|sleet/i.test(text);
    // Rain only in the lobby (it's the real weather outside); the show itself always gets snow.
    const inLobby = screenName === 'lobby';
    tv.classList.toggle('raining', rain && inLobby);
    tv.classList.toggle('snowing', st.snow !== false && !(rain && inLobby));
    if (rain && !$('#r1').style.background) paintRain();
    tv.classList.toggle('night', baked || !inLobby || late());
    tv.classList.toggle('nolights', st.lights === false);
  }

  // Every few minutes, when nobody's busy, the camera wanders off to see what's going on elsewhere.
  let visiting = false, quietSince = Date.now(), nextVisit = Date.now() + 75000, placeNo = Math.floor(Math.random() * 3), placeEl = null;
  function visit(name) {
    if (!window.Places || visiting || screenName !== 'lobby') return false;
    const n = name || Places.names[placeNo++ % Places.names.length];
    visiting = true;
    placeEl = Places.build(n, { tv: TV });
    $('#place').replaceChildren(placeEl);
    root.offsetWidth;
    folk('off');
    $('#wx').textContent = Places.title(n); $('#champ').textContent = '';
    requestAnimationFrame(() => requestAnimationFrame(() => visiting && tv.classList.add('visit')));
    later(goHome, 27000);
    return true;
  }
  function goHome() {
    if (!visiting) return;
    visiting = false; nextVisit = Date.now() + 150000 + Math.random() * 60000;
    tv.classList.remove('visit');
    const el = placeEl; placeEl = null;
    setTimeout(() => { if (el) { if (window.Places) Places.stop(el); el.remove(); } }, 1700);
    if (screenName === 'lobby') { folk('lobby'); if (S) lobby(); }
  }
  setInterval(() => {
    if (!active || calm || screenName !== 'lobby' || document.hidden) return;
    if (blocked()) { quietSince = Date.now(); return; }
    if (!visiting && Date.now() > nextVisit && Date.now() - quietSince > 25000) visit();
  }, 3000);
  // On a slow TV, thin the crowd out rather than let it stutter: time the frames now and then and ease off (or back up) a step.
  // The TV starts with a smaller crowd and earns the rest; once it has struggled, it never goes back up.
  let level = TV ? 1 : 2, slow = 0, quick = 0, most = 2;
  const crowd = () => { if (window.Folk && Folk.limit) Folk.limit(level); if (window.Town && Town.limit) Town.limit(level); if (window.Crowd) Crowd.limit(level); root.classList.toggle('lite', level < 1); };
  function gauge() {
    if (!active || screenName !== 'lobby' || document.hidden || blocked()) return;
    let n = 0; const t0 = performance.now();
    requestAnimationFrame(function f(t) {
      n++;
      if (t - t0 < 2000) return requestAnimationFrame(f);
      const fps = n * 1000 / (t - t0);
      slow = fps < 36 ? slow + 1 : 0; quick = fps > 54 ? quick + 1 : 0;
      if (level > 0 && (slow >= 2 || fps < 22)) { level--; most = level; slow = quick = 0; }
      else if (quick >= 3 && level < most) { level++; quick = 0; }
      crowd();
    });
  }
  if (!calm) setInterval(gauge, 10000);
  const sceneOf = () => ({ lobby: 'lobby', q: 'question', scores: 'scores', final: 'final' }[screenName] || 'off');
  const folk = (scene) => { if (window.Folk) Folk.scene(scene); if (window.Town) Town.scene(scene === 'lobby' ? 'lobby' : 'off'); if (window.Crowd) Crowd.scene(scene); };

  // Stickers from the phones do things in the village: snowballs, fireworks, presents. The rest puff out of your chimney.
  const wait = (a) => new Promise((r) => { a.onfinish = a.oncancel = r; });
  function thing(html, x, y, size) {
    const d = document.createElement('div');
    d.className = 'thing'; d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;margin:-${size / 2}px;font-size:${size * .8}px;line-height:${size}px`;
    d.innerHTML = `<div>${html}</div>`;
    $('#things').append(d);
    return d;
  }
  // Fly in an arc: the outer box slides sideways, the inner one goes up and down.
  function arc(d, dx, dy, high, ms, spin = 360) {
    d.firstChild.animate([{ transform: 'translateY(0) rotate(0)', easing: 'cubic-bezier(.2,.7,.5,1)' }, { transform: `translateY(${-high}px) rotate(${spin / 2}deg)`, offset: .5, easing: 'cubic-bezier(.5,0,.8,.3)' }, { transform: `translateY(${dy}px) rotate(${spin}deg)` }], { duration: ms, fill: 'forwards' });
    return wait(d.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: ms, fill: 'forwards' }));
  }
  const roofY = (h) => BASE - 300 * zoom + (T[h.i % 3].t + 30) * zoom;
  const shake = (h) => { const r = h.el.querySelector('.rise'); if (r) r.animate([0, -3, 3, -2, 2, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 420 }); };
  const SPLAT = '<svg viewBox="0 0 100 100"><path fill="#fff" d="M50 14c9 0 11 12 18 14s17-6 21 2-6 14-5 21 13 12 8 20-17 1-23 6-6 17-16 17-9-13-16-16-18 6-23-2 7-13 6-20S7 44 11 36s16 0 23-5 7-17 16-17z"/><circle cx="14" cy="80" r="6" fill="#fff"/><circle cx="90" cy="16" r="7" fill="#fff"/><circle cx="84" cy="88" r="5" fill="#fff"/></svg>';
  const present = (i) => { const [c1, , c2] = PAL[i % 6]; return `<svg viewBox="0 -10 44 56" overflow="visible"><path d="M3 14h38v30H3z" fill="${c1}"/><path d="M0 8h44v10H0z" fill="${c1}"/><path d="M0 18h44v4H0z" fill="#231a48" opacity=".25"/><path d="M18 8h8v36h-8z" fill="${c2}"/><path d="M22 8Q6 4 10-4 18-8 22 8 26-8 34-4 38 4 22 8z" fill="none" stroke="${c2}" stroke-width="5"/></svg>`; };
  let bangs = null;
  function bang(x, y, size = 420) {
    if (!bangs) bangs = burstImages();
    const d = thing(`<img alt="" src="${bangs[Math.floor(Math.random() * bangs.length)]}">`, x, y, size);
    wait(d.animate([{ transform: 'scale(.05)', opacity: 1, easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: 'scale(1)', opacity: 1, offset: .45 }, { transform: 'translateY(30px) scale(1.06)', opacity: 0 }], { duration: 2000, fill: 'both' })).then(() => d.remove());
  }
  async function sticker(fx) {
    if (screenName !== 'lobby' || calm) return false;
    const h = here.find((x) => x.p.name === fx.name);
    if (!h) return false;
    if (visiting) goHome();
    if ($('#things').children.length > (TV ? 5 : 10)) return true; // busy enough already
    const y = roofY(h);
    if (fx.sticker === '❄️' || fx.sticker === '⛄') {
      const others = here.filter((x) => x !== h), t = others[Math.floor(Math.random() * others.length)];
      const tx = t ? t.x : MX, ty = t ? BASE - 110 * zoom : 520;
      const ball = thing('<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#fff"/><path d="M8 27q12 12 27-2-4 13-15 13-8 0-12-11z" fill="#c9c8ea"/></svg>', h.x, y, 46);
      api.sfx('whoosh');
      await arc(ball, tx - h.x, ty - y, 170 + Math.abs(tx - h.x) * .18, 900);
      ball.remove();
      if (t) shake(t);
      const s = thing(SPLAT, tx, ty, 130);
      wait(s.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.1)', opacity: 1, offset: .08 }, { transform: 'scale(1)', opacity: 1, offset: .7 }, { transform: 'translateY(26px) scale(1,1.15)', opacity: 0 }], { duration: 2600, fill: 'both' })).then(() => s.remove());
    } else if (['🥳', '🔥', '👏'].includes(fx.sticker)) {
      const up = 190 + Math.random() * 130, r = thing('<svg viewBox="0 0 40 40"><path d="M20 2l7 12v14H13V14z" fill="#d8443f"/><path d="M13 20h14v5H13z" fill="#fff4df"/><path d="M15 29h10l-5 11z" fill="#ffcf6b"/></svg>', h.x, y, 46);
      api.sfx('whoosh');
      await wait(r.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${up - y}px)` }], { duration: 750, easing: 'cubic-bezier(.3,.6,.6,1)', fill: 'both' }));
      r.remove(); bang(h.x, up);
    } else if (fx.sticker === '🎁') {
      const x = MX - 110 + Math.random() * 220, g = thing(`<svg class="chute" viewBox="0 0 60 60"><path d="M2 32Q4 4 30 4t28 28q-7-6-14 0-7-6-14 0-7-6-14 0-7-6-14 0z" fill="#d8443f"/><path d="M16 32L30 58 44 32" stroke="#fff4df" stroke-width="2" fill="none"/></svg>${present(h.i)}`, x, 90, 70);
      await wait(g.animate([{ transform: 'translate(-60px,-160px) rotate(8deg)' }, { transform: 'translate(40px,150px) rotate(-8deg)', offset: .35, easing: 'ease-in-out' }, { transform: 'translate(-30px,420px) rotate(6deg)', offset: .75, easing: 'ease-in-out' }, { transform: 'translate(0,608px) rotate(0)' }], { duration: 3600, fill: 'both' }));
      wait(g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, delay: 1500, fill: 'both' })).then(() => g.remove());
    } else {
      const e = thing(esc(fx.sticker), h.x + 30 * zoom, y, 110);
      if (fx.sticker === '🎄' || fx.sticker === '❤️') shake(h);
      await wait(e.animate([{ transform: 'translate(0,20px) scale(.2)', opacity: 0 }, { transform: 'translate(8px,-60px) scale(1)', opacity: 1, offset: .22 }, { transform: 'translate(-14px,-190px) scale(1.05)', opacity: 1, offset: .7 }, { transform: 'translate(16px,-300px) scale(1.15)', opacity: 0 }], { duration: 3200, fill: 'both' }));
      e.remove();
    }
    return true;
  }

  // Messages from the phones pop up as a speech bubble from that person's house.
  function chat(fx) {
    if (fx.sticker) { if (screenName !== 'lobby' || calm || !here.some((x) => x.p.name === fx.name)) return false; sticker(fx); if (!fx.text) return true; }
    if (screenName !== 'lobby' || !fx.text) return false;
    const h = here.find((x) => x.p.name === fx.name);
    if (!h) return false;
    if (visiting) goHome();
    const old = h.el.querySelector('.say'); if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'say' + (h.x > MX ? ' left' : '');
    d.style.setProperty('--z', 1 / zoom);
    d.textContent = fx.text;
    h.el.style.zIndex = 5; h.el.firstChild.append(d);
    const high = 404 - (roofY(h) - 22 * zoom - d.offsetHeight); // keep clear of the title and the champion's name
    if (high > 0) d.style.bottom = `calc(360px - var(--roof) + ${22 - high / zoom}px)`;
    d.onanimationend = (e) => { if (e.target === d) { d.remove(); layout(); } };
    return true;
  }

  // The runaway elf, back from the phones.
  const elf = (fx) => active && window.Crowd && Crowd.elf(fx);

  // ---------------------------------------------------------------- the billboard at the start of a game
  const MODE_CARD = { quiz: 'quiz', mix: 'mix', music: 'music', pictures: 'pictures', logos: 'logos' };
  const GEE = { quiz: 'Phones at the ready', mix: 'Hats on, here we go', music: 'Ears at the ready', pictures: 'Eyes on the telly', flags: 'Around the world we go', logos: 'Shopping done yet?' };
  function intro() {
    const key = S.mode === 'pictures' && flagsOnly(S.settings) ? 'flags' : MODE_CARD[S.mode] || 'quiz';
    const card = CARDS.find((c) => c.key === key), unit = { music: 'songs', pictures: 'pictures', flags: 'flags', logos: 'logos' }[key] || 'questions';
    $('#dest h2').textContent = card.n;
    $('#dest p').textContent = `${S.total} ${unit}. ${GEE[key]}!`;
    $('#bill .pic').innerHTML = art(card.art);
    const b = $('#count b');
    let shown = 99;
    b.textContent = '';
    (function tick() {
      if (!active || !S || S.phase !== 'intro') return;
      const n = Math.max(1, Math.min(shown, Math.ceil((S.deadline - api.now()) / 1000)));
      if (S.deadline && n !== shown) {
        shown = n; b.textContent = n;
        b.classList.remove('hit'); b.offsetWidth; b.classList.add('hit');
        if (n <= 3) api.sfx('tick');
      }
      later(tick, 100);
    })();
  }

  // ---------------------------------------------------------------- question screens (built by host.js, dressed up here)
  function dress(app) {
    const q = S.question, prog = app.querySelector('.qprog'), text = app.querySelector('.qtext');
    if (q.total <= 30) {
      const cols = ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'];
      prog.className = 'qbulbs';
      prog.innerHTML = Array.from({ length: q.total }, (_, i) => `<i class="${i < q.index ? 'lit' : i === q.index ? 'lit now' : ''}" style="background:${cols[i % 4]}"></i>`).join('');
    }
    if (text) text.insertAdjacentHTML('beforeend', cap('qcap'));
    app.querySelectorAll('.option').forEach((o) => { o.classList.add('cracker'); o.insertAdjacentHTML('afterbegin', '<i class="ck l"></i><i class="ck r"></i>'); });
    fitQuestion(app);
    if (document.fonts) document.fonts.ready.then(() => app.querySelector('.question') && fitQuestion(app));
  }
  // Long questions and big text settings: shrink a little until it all fits above the houses.
  function fitQuestion(app, again) { // again: the fun fact has just arrived, so carry on from the size it already is
    const el = app.querySelector('.question'), last = app.querySelector('[data-fact]');
    let f = again ? parseFloat(app.style.getPropertyValue('--fit')) || 1 : 1;
    const least = .55 / Math.max(1, S.settings.tvScale || 1);
    if (!again) app.style.setProperty('--fit', 1);
    while (f > least && last.offsetTop + last.offsetHeight > el.clientHeight + 2) { f -= .03; app.style.setProperty('--fit', f.toFixed(2)); }
  }
  // Every player has a little house along the bottom. The lights come on when they've answered.
  const mini = (p) => { const h = here.find((x) => x.id === p.id), [wall, roof] = PAL[(h ? h.i : 0) % 6];
    return `<svg viewBox="0 0 120 112"><path d="M18 56L60 16l42 40v52H18z" fill="${wall}"/><path d="M60 16l42 40v52H60z" fill="#231a48" opacity=".15"/><path d="M4 58L60 8l56 50-8 8L60 26 12 66z" fill="${roof}"/><path d="M60 2L2 58q-2 9 6 8 6 0 8-7 6 5 11-4l33-30 33 30q5 9 11 4 2 7 8 7 8 1 6-8z" fill="#eef0fb"/><g class="bulbs"></g><circle cx="60" cy="74" r="29" fill="#fff4df"/><circle cx="60" cy="74" r="25" fill="#2d2a55"/></svg><svg class="glow" viewBox="0 0 120 112"><circle cx="60" cy="74" r="25" fill="#ffc766"/><ellipse cx="60" cy="109" rx="56" ry="6" fill="#ffcf8a" opacity=".7"/></svg>`; };
  const STAR = '<svg viewBox="0 0 100 100"><path fill="#ffcf6b" d="M50 0l7 28 18-22-5 28 27-9-20 20 23 5-23 6 20 19-27-8 5 27-18-21-7 27-7-27-18 21 5-27-27 8 20-19-23-6 23-5L3 25l27 9-5-28 18 22z"/><path fill="#fff4df" d="M50 24l4 17 13-9-7 14 17 4-17 4 7 14-13-9-4 17-4-17-13 9 7-14-17-4 17-4-7-14 13 9z"/></svg>';
  function pull() { // the right cracker goes bang
    const o = document.querySelector('.options.revealed .option.correct');
    if (!o || o.classList.contains('pulled')) return;
    o.classList.add('pulled');
    if (calm) return;
    const b = document.createElement('span');
    b.className = 'ck-bang'; b.innerHTML = STAR; o.append(b);
    b.animate([{ transform: 'scale(.1) rotate(-30deg)', opacity: 1 }, { transform: 'scale(1.25) rotate(8deg)', opacity: 1, offset: .35 }, { transform: 'scale(1.5) rotate(20deg)', opacity: 0 }], { duration: 750, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
    setTimeout(() => b.remove(), 800);
  }
  function strip(el, reveal) {
    if (reveal) { requestAnimationFrame(() => { const a = el.closest('.app'); if (a) fitQuestion(a, true); }); setTimeout(pull, TV ? 260 : 30); }
    const list = S.players.filter((p) => p.connected || p.answered).sort((a, b) => place(a) - place(b));
    el.style.setProperty('--n', Math.max(7, list.length));
    el.classList.toggle('many', list.length > 7);
    const ids = new Set(list.map((p) => p.id));
    [...el.children].forEach((c) => { if (!ids.has(c.dataset.id)) c.remove(); });
    for (const p of list) {
      let c = [...el.children].find((x) => x.dataset.id === p.id);
      if (!c) {
        c = document.createElement('div'); c.dataset.id = p.id;
        c.innerHTML = `${mini(p)}<span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span>`;
        el.append(c);
      }
      const cls = 'vh' + (p.answered ? ' done' : '') + (reveal ? (p.correct ? ' right' : ' wrong') : '');
      if (c.className !== cls) c.className = cls;
      if (c.dataset.r !== String(p.correctCount)) { c.dataset.r = p.correctCount; c.querySelector('.bulbs').innerHTML = string([[9, 66], [60, 15], [111, 66]], p.correctCount, 12, 4); }
      if (reveal && p.gain && !c.querySelector('.gain')) c.insertAdjacentHTML('beforeend', `<span class="gain">+${nf(p.gain)}</span>`);
    }
    if (reveal && list.some((p) => p.correct)) { if (window.Folk) Folk.cheer(); if (window.Crowd) Crowd.cheer(); }
  }
  const place = (p) => { const i = here.findIndex((h) => h.id === p.id); return i < 0 ? 99 : i; };

  // ---------------------------------------------------------------- score race: everyone's sleigh flies as far as their score
  const TRAIL = ['255,207,107', '255,125,110', '143,214,255', '143,224,176', '214,150,255', '255,177,102', '255,150,190'];
  function race(state, before) {
    const was = (p) => before.get(p.id) || 0;
    const show = S.players.length > 7 ? 6 : 7;
    const flying = S.players.slice(0, show).sort((a, b) => was(b) - was(a)), n = flying.length;
    const top = Math.max(1, ...S.players.map((p) => p.score)), X = (v) => 570 + v / top * 910;
    const gap = Math.min(150, 800 / n), y0 = 190 + (800 - gap * n) / 2;
    const q = S.question, leaders = S.players.filter((p) => p.score === S.players[0].score);
    const lead0 = S.players.length ? Math.max(...S.players.map(was)) : 0;
    $('#race h2').textContent = q ? `After question ${q.index + 1}` : 'The scores so far';
    $('#lanes').innerHTML = flying.map((p, i) => {
      const h = here.find((x) => x.id === p.id), c = PAL[(h ? h.i : i) % 6][0];
      return `<div class="lane ${lead0 && was(p) === lead0 ? 'lead' : ''}" data-id="${p.id}" style="top:${y0 + i * gap}px;transform:translateX(${X(was(p))}px)"><div class="trail" style="background:linear-gradient(90deg,rgba(${TRAIL[i % 7]},0) 10%,rgba(${TRAIL[i % 7]},.62))"></div><div class="who"><span>${esc(p.name)}</span><b>${nf(was(p))}</b></div><div class="bob" style="animation-delay:-${i * .37}s">${sled(c, '#ffcf6b', '#a8714e', 1)}<i>${esc(p.avatar)}</i></div><svg class="crown" viewBox="0 0 44 36"><path d="M2 8l10 9L22 0l10 17 10-9-5 27H7z" fill="#ffcf6b"/></svg></div>`;
    }).join('');
    $('#restline').textContent = S.players.slice(show).map((p) => `${p.rank}. ${p.name} ${nf(p.score)}`).join('   ');
    const lanes = flying.map((p) => ({ p, el: $(`.lane[data-id="${p.id}"]`), from: was(p) }));
    later(() => {
      const t0 = performance.now(), ms = 2600;
      lanes.forEach((l) => { l.el.style.transform = `translateX(${X(l.p.score)}px)`; });
      api.sfx('whoosh');
      (function up() {
        const t = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        lanes.forEach((l) => { l.el.querySelector('b').textContent = nf(l.from + (l.p.score - l.from) * e); });
        if (t < 1) later(up, TV ? 140 : 70);
      })();
      later(() => {
        if (!leaders.length || !leaders[0].score) return;
        lanes.forEach((l) => l.el.classList.toggle('lead', leaders.includes(l.p)));
        const wasLeader = lead0 && was(leaders[0]) === lead0;
        $('#race h2').textContent = leaders.length > 1 ? "It's neck and neck!" : wasLeader ? `${leaders[0].name} is still in front` : `${leaders[0].name} takes the lead!`;
        api.sfx('reveal');
      }, 1500);
    }, 1100);
  }

  // ---------------------------------------------------------------- finale
  function awards(stats) {
    const P = S.players;
    if (P.length < 2) return [];
    const best = (f, min) => { const l = P.map((p) => [p, f(stats.get(p.id) || { first: 0, wrong: 0, best: 0, low: 0 }, p)]).sort((a, b) => b[1] - a[1])[0]; return l && l[1] >= min ? l : null; };
    const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    const all = [
      ['Fastest fingers', best((x) => x.first, 1), (n) => `first ${times(n)}`],
      ['Elf catcher', best((x, p) => p.catches || 0, 1), (n) => `caught him ${times(n)}`],
      ['Best comeback', best((x, p) => x.low - p.rank, 2), (n) => `up ${n} places`],
      ['Hottest streak', best((x) => x.best, 3), (n) => `${n} in a row`],
      ['Most confidently wrong', best((x) => x.wrong, 1), (n) => times(n)],
    ].filter((a) => a[1]);
    // One each first, so the same person doesn't scoop the lot.
    const seen = new Set(), out = [], spare = [];
    for (const a of all.reverse()) (seen.has(a[1][0].id) ? spare : (seen.add(a[1][0].id), out)).push(a);
    return out.concat(spare).slice(0, 3).reverse();
  }
  function finale(state, stats, spoken) {
    syncHouses();
    const P = S.players, winners = P.filter((p) => p.score === P[0].score), done = new Set();
    const pts = (p) => `${nf(p.score)} ${p.score === 1 ? 'point' : 'points'}`;
    if (!$('#fw').children.length) paintFireworks();
    tv.classList.remove('won');
    $('#fin').querySelectorAll('.thing').forEach((e) => e.remove());
    $('#fin h2').textContent = 'And the winner is…'; $('#fin p').textContent = '';
    $('#aw').innerHTML = awards(stats).map(([t, [p, n], say]) => `<div><i>${esc(p.avatar)}</i><span>${t}<br><b>${esc(p.name)}</b> <small>${say(n)}</small></span></div>`).join('');
    $('#finfoot span').textContent = P.slice(3).map((p) => `${p.rank}. ${p.name} ${nf(p.score)}`).join('   ');
    const plaque = (el, p, n) => { el.innerHTML = p ? `${cap()}<i>${esc(p.avatar)}</i><span>${n === 2 ? 'Second' : 'Third'} place<b>${esc(p.name)}</b>${pts(p)}</span>` : ''; el.className = 'plaque'; };
    const tied = winners.length > 1;
    plaque($('#pl2'), tied ? null : P[1], 2); plaque($('#pl3'), tied && winners.length > 2 ? null : P[2], 3);
    const show = (n) => {
      if (done.has(n) || screenName !== 'final') return;
      done.add(n);
      if (n > 1) { const el = $('#pl' + n); if (el.innerHTML) { el.classList.add('in'); api.sfx('reveal'); } return; }
      show(3); show(2);
      if (!P.length) return;
      const w = here.find((h) => h.id === P[0].id), z = tied || !w ? 1.12 : 1.35 / zoom, x = tied || !w ? MX : w.x;
      $('#fin h2').textContent = tied ? "It's a tie!" : `${P[0].name} wins!`;
      fitWinner();
      $('#fin p').textContent = tied ? `${winners.map((p) => p.name).join(' and ')}, on ${pts(P[0])}` : pts(P[0]);
      tv.style.setProperty('--tz', tied || !w ? 1 : zoom);
      tv.classList.add('won');
      if (w && !tied) w.el.classList.add('star');
      $('#street').style.transform = `translate(${960 - x * z}px,${800 - BASE * z}px) scale(${z})`;
      api.sfx('fanfare'); if (window.Crowd) Crowd.cheer(true);
      Look.Confetti.burst({ x: .5, y: .35, count: TV ? 140 : 260, spread: 1.2 });
      if (w && !tied) later(() => delivery(w), 2600);
      later(() => Look.Confetti.burst({ x: .2, y: .3, count: TV ? 80 : 150 }), 1500);
      later(() => Look.Confetti.burst({ x: .8, y: .3, count: TV ? 80 : 150 }), 2100);
    };
    // Each place appears as the quizmaster names it (or on a timer, if the voice is off or slow).
    [[3, 2500], [2, 5500], [1, 9000]].forEach(([n, ms]) => later(() => show(n), spoken ? ms + 16000 : ms));
    return (cue) => show(Number(cue[1]));
  }
  // Santa flies over and drops the winner's presents off in person.
  function delivery(w) {
    if (screenName !== 'final' || calm) return;
    const d = document.createElement('div');
    d.id = 'delivery';
    d.innerHTML = sled('#c4574f', '#ffcf6b', '#a8714e', 1).replace('</svg>', '<path d="M34 34q2-26 18-26t20 26z" fill="#d8443f"/><circle cx="53" cy="8" r="13" fill="#f6cfa8"/><path d="M41 12q12 20 25 0-3 21-13 21T41 12z" fill="#fff"/><path d="M39 3Q48-20 70-10l-4 12z" fill="#d8443f"/><path d="M38 4h29" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="71" cy="-9" r="5" fill="#fff"/><path d="M8 36q-4-24 13-24t14 24z" fill="#8a5a3c"/></svg>');
    $('#fin').append(d);
    wait(d.animate([{ transform: 'translate(-700px,390px) rotate(-3deg) scale(1.5)' }, { transform: 'translate(900px,370px) rotate(2deg) scale(1.5)', offset: .5 }, { transform: 'translate(2400px,250px) rotate(-6deg) scale(1.5)' }], { duration: 6500, fill: 'both' })).then(() => d.remove());
    [0, 1, 2, 3, 4].forEach((i) => later(() => {
      const g = document.createElement('div');
      g.className = 'thing'; g.style.cssText = `left:${760 + i * 90}px;top:450px;width:74px;height:74px`;
      g.innerHTML = `<div>${present(i + 1)}</div>`;
      $('#fin').append(g);
      const end = 300 + (i % 2) * 26;
      g.firstChild.animate([{ transform: 'rotate(-30deg)' }, { transform: 'rotate(18deg)', offset: .7 }, { transform: 'rotate(0)' }], { duration: 1300, fill: 'both' });
      g.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: .1 }, { transform: `translateY(${end}px)`, offset: .72, easing: 'ease-out' }, { transform: `translateY(${end - 46}px)`, offset: .85, easing: 'ease-in' }, { transform: `translateY(${end}px)`, opacity: 1 }], { duration: 1300, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
    }, 2500 + i * 330));
  }
  function fitWinner() { const h = $('#fin h2'); let f = 168; h.style.fontSize = f + 'px'; while (f > 70 && h.scrollWidth > h.clientWidth) { f -= 8; h.style.fontSize = f + 'px'; } }

  // ---------------------------------------------------------------- changing screens
  function screen(state, fresh) {
    S = state;
    const name = ['reading', 'answering', 'reveal'].includes(S.phase) ? 'q' : S.phase;
    if (name !== screenName) {
      clearTimers();
      if (visiting) goHome();
      if (name !== 'scores') $('#lanes').textContent = '';
      screenName = name;
      nextVisit = Date.now() + 75000; quietSince = Date.now();
      $('#street').style.transform = '';
      here.forEach((h) => h.el.classList.remove('star'));
      tv.className = 's-' + name;
      folk(sceneOf());
    }
    sky();
    if (name === 'lobby') lobby(); else if (fresh) syncHouses();
  }

  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080), x = (innerWidth - 1920 * s) / 2, y = (innerHeight - 1080 * s) / 2;
    $('#fit').style.transform = `translate(${x}px,${y}px) scale(${s})`;
    const st = document.body.style;
    if (window.Crowd) Crowd.size(s);
    st.setProperty('--s', s); st.setProperty('--ox', x + 'px'); st.setProperty('--oy', y + 'px');
  }

  function init(a) {
    api = a;
    root = document.createElement('div'); root.id = 'village'; root.innerHTML = HTML; root.style.display = 'none';
    document.body.insertBefore(root, document.getElementById('app'));
    tv = $('#tv');
    paint(); drawTree(); if (TV && late()) bake();
    if (!calm) setTimeout(() => { if (!$('#fw').children.length) paintFireworks(); }, 9000); // ready long before the finale, not during it
    $('#santa').innerHTML = sled('#17143a', '#17143a', '#17143a', 1).replace('<svg', '<svg width="420" height="132"').replace('</svg>', '<circle cx="52" cy="26" r="17" fill="#17143a"/><path d="M36 20Q46-10 74 6l-8 16z" fill="#17143a"/><circle cx="16" cy="26" r="18" fill="#17143a"/></svg>');
    $('#cards').innerHTML = CARDS.map((c, i) => `<button class="card" ${i ? '' : 'data-start'} data-card="${c.key}" tabindex="-1" style="left:${74 + i * 256}px" data-i="${i}">${art(c.art)}<span>${c.n}</span></button>`).join('');
    $('#cards').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (b) { pick(+b.dataset.i); press(); } });
    $('#cards').addEventListener('focusin', (e) => { const b = e.target.closest('.card'); if (b) pick(+b.dataset.i); });
    $('[data-again]').onclick = () => api.emit('host:end');
    document.addEventListener('click', () => setTimeout(holdFocus, 60));
    // Laptop keys: left and right choose, Enter (or Space) goes. On the Fire TV, remote.js moves the highlight itself.
    addEventListener('keydown', (e) => {
      quietSince = Date.now();
      if (!active || screenName !== 'lobby' || blocked() || e.target.matches('input, select, textarea')) return;
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d && e.key !== 'Enter') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (visiting) goHome();
      if (d) pick(sel + d); else press();
    }, true);
    addEventListener('resize', fit); fit(); pick(0);
    const cr = document.createElement('link'); cr.rel = 'stylesheet'; cr.href = '/css/crackers.css'; document.head.append(cr);
    // The characters and places are extras: the village works without them.
    if (!calm) for (const n of ['folk', 'town', 'cast', 'crowd', 'places']) {
      if (n !== 'cast') { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/css/village-${n}.css`; document.head.append(l); }
      const s = document.createElement('script'); s.async = false; s.src = `/js/village-${n}.js`; document.head.append(s); // (in order: the crowd needs the first two)
      if (n === 'crowd') { s.onload = () => { Crowd.init({ far: $('#crowdFar'), back: $('#crowdBack'), door: $('#crowdDoor'), front: $('#crowd') }, { tv: TV, ctx: () => ({ names: here.map((h) => h.p.name), busy: blocked() || !!root.querySelector('.say') }) }).then(() => { fit(); crowd(); if (active && screenName) folk(sceneOf()); }); }; continue; }
      if (n === 'folk' || n === 'town') s.onload = () => { if (n === 'folk') Folk.init({ back: $('#folkBack'), front: $('#folkFront'), sky: $('#folkSky') }, { tv: TV }); else Town.init($('#town'), { tv: TV, doors: () => here.map((h) => ({ x: h.x, k: zoom })) }); if (active && screenName) folk(sceneOf()); crowd(); };
    }
  }
  function on(yes) {
    active = yes;
    root.style.display = yes ? '' : 'none';
    clearTimers(); if (visiting) goHome();
    screenName = '';
    if (!yes) folk('off');
  }

  return { init, on, screen, chat, elf, intro, dress, strip, race, finale, press, visit, home: goHome };
})();
