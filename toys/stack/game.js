'use strict';
const {Engine,Bodies,Body,Composite,Constraint,Events,Query}=Matter;
const W=1280,H=720,GY=640,ROUND=60;
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
let sc=1,ox=0,oy=0,dpr=1;
function resize(){dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(innerWidth*dpr);cv.height=Math.round(innerHeight*dpr);sc=Math.min(cv.width/W,cv.height/H);ox=(cv.width-W*sc)/2;oy=(cv.height-H*sc)/2;}
addEventListener('resize',resize);resize();
const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
function norm(a){while(a>Math.PI)a-=TAU;while(a<-Math.PI)a+=TAU;return a;}
// seeded rng for decor
let _s=7;const srnd=()=>{_s=(_s*16807)%2147483647;return (_s-1)/2147483646;};

/* ---------------- AUDIO ---------------- */
let AC=null,master=null,noiseBuf=null;
function audioInit(){if(AC){if(AC.state==='suspended')AC.resume();return;}
 try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
 master=AC.createGain();master.gain.value=.55;
 const comp=AC.createDynamicsCompressor();master.connect(comp);comp.connect(AC.destination);
 noiseBuf=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 startMusic();}
function tone(type,f0,f1,dur,vol,delay,dest){if(!AC)return;const t=AC.currentTime+(delay||0);const o=AC.createOscillator(),g=AC.createGain();
 o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+0.008);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
 o.connect(g);g.connect(dest||master);o.start(t);o.stop(t+dur+.05);}
function noise(dur,vol,ftype,f0,f1,delay){if(!AC)return;const t=AC.currentTime+(delay||0);const s=AC.createBufferSource();s.buffer=noiseBuf;s.loop=true;
 const f=AC.createBiquadFilter();f.type=ftype;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
 const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
 s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+dur+.05);}
const sfx={
 thump(v){tone('sine',150+v*6,45,.16,clamp(v/14,.1,.7));noise(.07,clamp(v/30,.04,.3),'lowpass',900,200);},
 boing(){tone('sine',220,620,.18,.35);tone('sine',620,200,.25,.3,.15);},
 yell(p){if(!AC)return;const t=AC.currentTime;const o=AC.createOscillator(),g=AC.createGain(),f=AC.createBiquadFilter(),l=AC.createOscillator(),lg=AC.createGain();
  o.type='sawtooth';f.type='bandpass';f.frequency.value=900;f.Q.value=2.5;const b=p||1;
  o.frequency.setValueAtTime(300*b,t);o.frequency.linearRampToValueAtTime(620*b,t+.12);o.frequency.linearRampToValueAtTime(260*b,t+.5);
  l.frequency.value=24;lg.gain.value=18;l.connect(lg);lg.connect(o.frequency);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.3,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+.55);
  o.connect(f);f.connect(g);g.connect(master);o.start(t);l.start(t);o.stop(t+.6);l.stop(t+.6);},
 hya(){tone('sawtooth',260,120,.25,.25);noise(.22,.18,'bandpass',500,2200);},
 whoosh(){noise(.25,.25,'bandpass',300,2000);},
 pop(m){const f=440*Math.pow(2,(m||1)/5);tone('triangle',f,f*1.5,.12,.3);tone('sine',f*2,f*3,.1,.12,.03);},
 squeak(){tone('square',1700,2900,.07,.12);tone('square',2900,2000,.06,.1,.07);},
 boom(){noise(1,.9,'lowpass',2500,50);tone('sine',110,28,.9,.9);noise(.15,.5,'highpass',2000,6000);},
 crash(){for(let i=0;i<7;i++){noise(.18,.4,'bandpass',rnd(300,1800),150,i*.07);tone('square',rnd(90,200),50,.12,.15,i*.07);}noise(.8,.4,'lowpass',2000,100);},
 tower(){sfx.crash();tone('sawtooth',200,700,.35,.2,.3);tone('sawtooth',300,900,.4,.2,.5);tone('sawtooth',400,1200,.5,.2,.7);},
 fire(){noise(.5,.35,'bandpass',300,1500);tone('sawtooth',100,500,.4,.15);},
 tick(){tone('square',900,900,.04,.15);},
 end(){[0,1,2].forEach(i=>tone('triangle',330*Math.pow(1.26,i),330*Math.pow(1.26,i),.25,.3,i*.12));},
 ding(){tone('sine',880,880,.3,.3);tone('sine',1320,1320,.4,.25,.1);tone('sine',1760,1760,.5,.2,.2);}
};
// tiny groove (quiet bass + kick) for juice
let musicOn=false;
function startMusic(){if(musicOn)return;musicOn=true;let step=0;const bass=[55,0,55,82.4,0,65.4,0,73.4,55,0,55,98,0,82.4,73.4,65.4];
 const bg=AC.createGain();bg.gain.value=.25;bg.connect(master);
 setInterval(()=>{if(!AC||AC.state!=='running')return;const n=bass[step%16];
  if(step%4===0)tone('sine',130,40,.18,.5,0,bg);
  if(step%4===2)noise(.05,.15,'highpass',6000,8000);
  if(n)tone('square',n*2,n*2,.14,.12,0,bg);
  step++;},135);}

/* ---------------- INPUT ---------------- */
const keys={};let jumpReq=0,flopReq=0,touchMode=false,firstInput=false;
const touchBtn={left:false,right:false};
addEventListener('keydown',e=>{const k=e.code;audioInit();
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(k))e.preventDefault();
 if(e.repeat)return;keys[k]=true;firstInput=true;
 if(k==='ArrowUp'||k==='KeyW')jumpReq=.15;
 if(k==='Space')flopReq=.15;
 if(k==='KeyR'||((k==='Enter')&&state==='over'))reset();});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
const btns=[{id:'left',x:30,y:560,w:120,h:120},{id:'right',x:170,y:560,w:120,h:120},{id:'jump',x:850,y:560,w:120,h:120},{id:'flop',x:1000,y:560,w:150,h:120},{id:'redo',x:1170,y:20,w:90,h:90}];
const ptrs={};
function ptrBtn(e){const x=(e.clientX*dpr-ox)/sc,y=(e.clientY*dpr-oy)/sc;for(const b of btns)if(x>=b.x-10&&x<=b.x+b.w+10&&y>=b.y-10&&y<=b.y+b.h+10)return b.id;return null;}
cv.addEventListener('pointerdown',e=>{audioInit();if(e.pointerType==='touch')touchMode=true;firstInput=true;
 if(state==='over'&&overT>1.2){reset();return;}
 const id=ptrBtn(e);ptrs[e.pointerId]=id;if(id==='jump')jumpReq=.15;if(id==='flop')flopReq=.15;if(id==='redo')reset();
 if(!id&&e.pointerType==='touch'){/* tap anywhere = flop */flopReq=.15;}
 updTouch();});
cv.addEventListener('pointermove',e=>{if(ptrs[e.pointerId]!==undefined){ptrs[e.pointerId]=ptrBtn(e);updTouch();}});
const up=e=>{delete ptrs[e.pointerId];updTouch();};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
function updTouch(){touchBtn.left=touchBtn.right=false;for(const k in ptrs){if(ptrs[k]==='left')touchBtn.left=true;if(ptrs[k]==='right')touchBtn.right=true;}}

/* ---------------- WORLD ---------------- */
let engine,world,state='play',roundT=0,gameT=0,score=0,best=+(localStorage.getItem('bosse-best')||0),overT=0;
let combo=0,comboT=0,mult=1,scoreScale=1,ts=1,tsTarget=1,slowT=0,shakeA=0,flash=0,camY=0;
let dyn=[],people=[],bugs=[],particles=[],popups=[],tower=null,bosse=null,fireX=1010,towerX=830,sparkStars=[];
let towerArmed=true,towerRebuilds=0,towerDownT=0,lastScoreEv=0,newBest=false,roundCount=0;

function mk(body,kind,extra){body.kind=kind;body.lastHit=-9;body.cool=0;body.fireCool=0;Object.assign(body,extra||{});Composite.add(world,body);dyn.push(body);return body;}
function addStatic(b){b.kind='ground';b.isStatic=true;Composite.add(world,b);return b;}

function makeRagdoll(x,s,style,isBosse){
 const group=-(people.length+1+(isBosse?100:0));
 const o=(e)=>Object.assign({collisionFilter:{group},friction:.6,frictionStatic:.8,frictionAir:.012,restitution:.15},e||{});
 const hipY=GY-36*s-1,torsoY=hipY-21*s,headY=torsoY-21*s-15*s;
 const r={s,style,isBosse,group,limp:0,face:1,phase:rnd(0,6),grounded:0,shout:0,scare:0,wob:rnd(0,6),flop:0,flopCD:0,dirIn:0,bodies:[],ai:{dir:0,t:0,jt:2},yellCD:0};
 r.torso=Bodies.rectangle(x,torsoY,28*s,42*s,o({chamfer:{radius:8*s},density:.0016}));
 r.head=Bodies.circle(x,headY,17*s,o({density:.0012,restitution:.3}));
 r.armL=Bodies.rectangle(x-14*s,torsoY-17*s+13*s,10*s,30*s,o({chamfer:{radius:4*s},density:.0006}));
 r.armR=Bodies.rectangle(x+14*s,torsoY-17*s+13*s,10*s,30*s,o({chamfer:{radius:4*s},density:.0006}));
 r.legL=Bodies.rectangle(x-7*s,GY-18*s-1,13*s,36*s,o({chamfer:{radius:4*s},density:.0012,friction:.9}));
 r.legR=Bodies.rectangle(x+7*s,GY-18*s-1,13*s,36*s,o({chamfer:{radius:4*s},density:.0012,friction:.9}));
 r.bodies=[r.torso,r.head,r.armL,r.armR,r.legL,r.legR];
 for(const b of r.bodies){mk(b,isBosse?'bosse':'surv',{owner:r});}
 r.head.part='head';
 const C=(a,b,pa,pb,st)=>{const c=Constraint.create({bodyA:a,bodyB:b,pointA:pa,pointB:pb,length:0,stiffness:st,damping:.12});Composite.add(world,c);return c;};
 C(r.torso,r.head,{x:0,y:-21*s},{x:0,y:15*s},.55);
 C(r.torso,r.armL,{x:-14*s,y:-17*s},{x:0,y:-13*s},.6);
 C(r.torso,r.armR,{x:14*s,y:-17*s},{x:0,y:-13*s},.6);
 C(r.torso,r.legL,{x:-7*s,y:21*s},{x:0,y:-16*s},.9);
 C(r.torso,r.legR,{x:7*s,y:21*s},{x:0,y:-16*s},.9);
 people.push(r);return r;}

function steer(b,target,kp,kd,cap){const e=norm(target-b.angle);let av=b.angularVelocity+e*kp-b.angularVelocity*kd;if(cap)av=clamp(av,-cap,cap);Body.setAngularVelocity(b,av);}
function setV(b,x,y){Body.setVelocity(b,{x:x===null?b.velocity.x:x,y:y===null?b.velocity.y:y});}
let solidsCache=[];
function isGrounded(r){let hit=false;for(const l of [r.legL,r.legR]){if(l.position.y>GY-r.s*20-2)return true;
  for(const b of solidsCache){if(b.owner===r||b.isSensor)continue;if(Math.abs(b.position.x-l.position.x)>90)continue;
   if(Query.collides(l,[b]).length){return true;}}}return hit;}

function updateRagdoll(r,dt,input){
 const s=r.s;r.limp=Math.max(0,r.limp-dt);r.flop=Math.max(0,r.flop-dt);r.flopCD=Math.max(0,r.flopCD-dt);r.shout=Math.max(0,r.shout-dt);r.scare=Math.max(0,r.scare-dt);r.yellCD=Math.max(0,r.yellCD-dt);
 const g=isGrounded(r);r.grounded=g?.12:Math.max(0,r.grounded-dt);
 const dir=input.dir;r.dirIn=dir;if(dir!==0)r.face=dir;
 const limp=r.limp>0;const t=gameT;
 if(!limp){
  const lean=dir*(r.isBosse?.2:.1)+Math.sin(t*3+r.wob)*.05;
  steer(r.torso,lean,.05,.28,.3);
  steer(r.head,r.torso.angle+Math.sin(t*5+r.wob)*.12+dir*.08,.04,.25,.3);
  const moving=dir!==0&&g;if(moving)r.phase+=.24*(r.isBosse?1:.5);
  const sw=moving?Math.sin(r.phase)*.75:0;
  steer(r.legL,sw,.07,.32,.4);steer(r.legR,-sw,.07,.32,.4);
  const aw=r.scare>0?Math.sin(t*28+r.wob)*2.2:(moving?Math.sin(r.phase)*1.0:Math.sin(t*3+r.wob)*.15);
  steer(r.armL,r.scare>0?aw:aw,.06,.2,.5);steer(r.armR,r.scare>0?-aw*.9+3:-aw,.06,.2,.5);
  const sp=(r.isBosse?3.6:1.5)*dir;const gain=g?.2:.035;
  for(const b of [r.torso,r.head,r.legL,r.legR]){if(dir!==0||g)setV(b,lerp(b.velocity.x,sp,gain*(dir===0?.5:1)),null);}
  if(g){const f=-r.torso.mass*.001*.82;Body.applyForce(r.torso,r.torso.position,{x:0,y:f});}
 }else{
  for(const b of r.bodies)Body.setAngularVelocity(b,b.angularVelocity*.985);
  steer(r.head,r.torso.angle,.01,.1);
  if(r.flop<=0&&r.limp<.5&&g){/* get up wobble */const e=norm(0-r.torso.angle);Body.setAngularVelocity(r.torso,r.torso.angularVelocity+e*.02);}
 }
 if(input.jump&&r.grounded>0){r.grounded=0;for(const b of r.bodies)setV(b,b.velocity.x,-(r.isBosse?10.2:7.5));r.jumpT=.2;if(r.isBosse){sfx.boing();puff(r.legL.position.x,GY,6,'#e9c28a');}}
 if(input.flop&&r.flopCD<=0&&r.isBosse){
  r.flopCD=.7;r.flop=.65;r.limp=1.0;const f=r.face;
  for(const b of r.bodies){setV(b,f*(g?9:10),g?-7.5:-3);}
  setV(r.head,f*17,g?-6:-1);setV(r.torso,f*13,g?-8:-2);
  Body.setAngularVelocity(r.torso,f*.32);Body.setAngularVelocity(r.head,f*.2);
  sfx.hya();sfx.whoosh();shake(4);for(let i=0;i<8;i++)particle({x:r.torso.position.x,y:r.torso.position.y+10,vx:-f*rnd(1,5),vy:rnd(-2,1),life:.4,size:rnd(4,9),type:'dust',color:'#d6c9b0'});}
 // AI
 if(!r.isBosse){}
 for(const b of r.bodies){if(b.position.y>GY+200){Body.setPosition(b,{x:W/2,y:GY-200});setV(b,0,0);}}
}

function buildWorld(){
 engine=Engine.create({positionIterations:10,velocityIterations:8});world=engine.world;engine.gravity.y=1;
 dyn=[];people=[];bugs=[];particles=[];popups=[];
 addStatic(Bodies.rectangle(W/2,GY+60,4000,120,{friction:.9,frictionStatic:1}));
 addStatic(Bodies.rectangle(-40,-500,80,3000));addStatic(Bodies.rectangle(W+40,-500,80,3000));
 addStatic(Bodies.rectangle(W/2,-1800,4000,80));
 // props
 const crate=(x,y,sz)=>mk(Bodies.rectangle(x,y,sz,sz,{friction:.7,restitution:.1,chamfer:{radius:3},density:.0012}),'crate',{w:sz,h:sz});
 const barrel=(x,y,exp)=>mk(Bodies.rectangle(x,y,36,52,{friction:.5,restitution:.2,chamfer:{radius:10},density:.0013}),'barrel',{explosive:!!exp,w:36,h:52});
 const tyre=(x,y)=>mk(Bodies.circle(x,y,27,{friction:.8,restitution:.75,density:.0008,frictionAir:.004}),'tyre',{rad:27});
 barrel(470,GY-27);barrel(520,GY-27);barrel(700,GY-27,true);barrel(1240,GY-27);
 tyre(400,GY-28);tyre(940,GY-28);
 crate(590,GY-20,40);crate(590,GY-62,40);crate(1180,GY-18,36);crate(1181,GY-55,36);
 buildTower();
 for(let i=0;i<40;i++)Engine.update(engine,16.667);
 for(const b of dyn){Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);}
 // people
 bosse=makeRagdoll(300,1.12,{shirt:'#4f8088',pants:'#3d4047',hair:'#d8402c',band:'#eadfc4',skin:'#e8b088'},true);
 const sv=[[215,'#a58a4a','#4a3a2c','#8a6a44'],[640,'#7a5a52','#34363c','#2a2624'],[1090,'#6f7f56','#4a4a3a','#b0824a']];
 sv.forEach((v,i)=>{const r=makeRagdoll(v[0],.92,{shirt:v[1],pants:v[2],hair:v[3],skin:i===1?'#c98b66':'#f0b690'},false);r.ai.dir=Math.random()<.5?-1:1;r.ai.t=rnd(1,3);});
 // bugs
 for(let i=0;i<3;i++){const b=mk(Bodies.circle([450,745,1135][i],GY-12,10,{restitution:.6,friction:.3,density:.0008}),'bug',{hopT:rnd(.5,2),hue:[72,38,12][i]});bugs.push(b);}
 Events.on(engine,'collisionStart',e=>{for(const p of e.pairs)handlePair(p.bodyA,p.bodyB,p);});
}
function buildTower(){
 const crates=[];
 for(let k=0;k<5;k++)for(const dx of [-21,21]){const b=mk(Bodies.rectangle(towerX+dx,GY-20-41*k-1,40,40,{friction:.9,frictionStatic:1,restitution:.05,chamfer:{radius:3},density:.0011}),'crate',{w:40,h:40,tower:true,row:k});crates.push(b);}
 const plank=mk(Bodies.rectangle(towerX,GY-20-41*5-6,110,10,{friction:.9,frictionStatic:1,density:.0011}),'plank',{w:110,h:10,tower:true,row:5});crates.push(plank);
 const flag=mk(Bodies.rectangle(towerX+30,GY-20-41*5-6-36,6,64,{friction:.6,density:.0004}),'flag',{w:6,h:64,tower:true,row:6});crates.push(flag);
 tower={parts:crates};towerArmed=true;
}

/* ---------------- FX ---------------- */
function particle(p){p.t=0;p.max=p.life;p.g=p.g===undefined?(p.type==='flame'?-.05:p.type==='dust'?-.01:.28):p.g;if(particles.length<700)particles.push(p);}
function puff(x,y,n,col){for(let i=0;i<n;i++)particle({x:x+rnd(-12,12),y:y-rnd(0,4),vx:rnd(-2.5,2.5),vy:rnd(-2.5,-.3),life:rnd(.3,.6),size:rnd(5,12),type:'dust',color:'#c9bba2'});}
function sparks(x,y,n,cols){for(let i=0;i<n;i++){const a=rnd(0,TAU),v=rnd(2,9);particle({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2,life:rnd(.3,.8),size:rnd(2,5),type:'spark',color:cols?cols[(Math.random()*cols.length)|0]:'#f4b848'});}}
function stars(x,y,n){for(let i=0;i<n;i++){const a=rnd(0,TAU),v=rnd(3,8);particle({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-3,life:rnd(.5,1),size:rnd(6,12),type:'star',color:['#eadfc4','#e8782c','#c8b894'][(Math.random()*3)|0],rot:rnd(0,6),vr:rnd(-.3,.3)});}}
function shake(a){shakeA=Math.min(30,Math.max(shakeA,a));}
function slowmo(d,s){slowT=Math.max(slowT,d);tsTarget=Math.min(tsTarget,s);slowS=s;}
let slowS=1;
function popup(x,y,text,o){popups.push(Object.assign({x,y,text,t:0,life:1.1,size:34,rot:rnd(-.12,.12),icon:null,big:false},o||{}));}
let evLog=[];function addScore(base,x,y,o){o=o||{};evLog.push([+roundT.toFixed(2),base,o.icon||'',Math.round(x),Math.round(y)]);combo++;comboT=2.6;const nm=Math.min(8,1+Math.floor(combo/5));const up=nm>mult;mult=nm;
 const pts=Math.round(base*mult/5)*5||5;score+=pts;scoreScale=1.5;lastScoreEv=gameT;
 sfx.pop(Math.min(mult,10)+(Math.random()*.5));
 popup(x,y-20,'+'+pts,{size:o.size||clamp(24+pts/25,26,60),icon:o.icon,big:o.big,life:o.life||.9,col:o.col});
 if(up&&mult>1)popup(x,y-70,'x'+mult,{size:44,col:'hot',life:.9});
 return pts;}

/* ---------------- COLLISIONS ---------------- */
const KMULT={crate:1,barrel:1.2,tyre:1.5,bug:3,surv:2,plank:1.2,flag:2,bosse:0};
function ragdollOf(b){return b.owner||null;}
function scare(r,x){if(!r||r.isBosse)return;r.scare=1.4;r.shout=1;if(r.yellCD<=0){r.yellCD=1.6;sfx.yell(rnd(.8,1.5));}}
function explode(b){if(b.dead)return;b.dead=true;const x=b.position.x,y=b.position.y;Composite.remove(world,b);dyn.splice(dyn.indexOf(b),1);
 for(const o of dyn){if(o.isStatic)continue;const dx=o.position.x-x,dy=o.position.y-y,d=Math.hypot(dx,dy)||1;if(d<320){const f=(1-d/320)*22;setV(o,o.velocity.x+dx/d*f,o.velocity.y+dy/d*f-f*.4);Body.setAngularVelocity(o,rnd(-.4,.4));o.lastHit=gameT;
  if(o.owner){o.owner.limp=Math.max(o.owner.limp,1.2);scare(o.owner);}}}
 for(let i=0;i<40;i++)particle({x,y,vx:rnd(-9,9),vy:rnd(-12,2),life:rnd(.4,1),size:rnd(8,22),type:'fire',color:['#f4c860','#e8782c','#b8381c'][(Math.random()*3)|0]});
 sparks(x,y,40,['#eadfc4','#f4b848','#e8782c']);puff(x,y,14,'#5a5258');
 sfx.boom();shake(26);flash=.8;slowmo(.7,.25);
 addScore(500,x,y-40,{icon:'boom',big:true,size:90,life:1.5});}
function handlePair(a,b,p){
 if(a.isStatic&&b.isStatic)return;
 if(roundT<.4)return;
 const rv=Math.hypot(a.velocity.x-b.velocity.x,a.velocity.y-b.velocity.y);
 const sp=(p.collision.supports&&p.collision.supports[0])||{x:(a.position.x+b.position.x)/2,y:(a.position.y+b.position.y)/2};
 if(rv>3.2&&(a.cool<gameT-.08||b.cool<gameT-.08)){sfx.thump(rv);}
 if(rv>6){puff(sp.x,sp.y,Math.min(8,rv|0),'#f1d6a4');}
 if(rv>8)sparks(sp.x,sp.y,6);
 const gnd=a.isStatic||b.isStatic;
 // explosive barrel
 for(const [x,o] of [[a,b],[b,a]]){if(x.explosive&&!x.dead&&rv>(gnd?11:7.5)){if((o.owner&&o.owner.isBosse)||gameT-o.lastHit<1.2||gameT-x.lastHit<1.2){explode(x);return;}}}
 const bo=(a.owner&&a.owner.isBosse)?a:(b.owner&&b.owner.isBosse)?b:null;
 const other=bo?(bo===a?b:a):null;
 if(bo&&other&&!other.isStatic&&!(other.owner&&other.owner.isBosse)){
  if(rv>(other.owner&&bo.owner.flop<=0?9:4.5)&&other.cool<gameT){
   other.cool=gameT+.28;other.lastHit=gameT;
   const head=bo.part==='head'&&bo.owner.flop>0&&rv>8;
   const k=(KMULT[other.kind]||1)*(other.tower?1.5:1);let base=Math.round(Math.pow(rv,1.35)*1.6*k)*(head?1.6:1);
   if(other.owner&&other.owner!==bo.owner){scare(other.owner);other.owner.limp=Math.max(other.owner.limp,.7);}
   if(other.kind==='bug'){sfx.squeak();stars(sp.x,sp.y,6);}
   if(head){stars(sp.x,sp.y,10);shake(10);}
   addScore(base,sp.x,sp.y,{icon:other.kind==='bug'?'bug':(head?'star':null)});
   if(rv>11){shake(12);slowmo(.22,.35);flash=Math.max(flash,.25);sparks(sp.x,sp.y,16);}
  }
 }else if(!gnd&&rv>5&&(a.owner!==b.owner||!a.owner)){
  const ra=gameT-a.lastHit<1.3,rb=gameT-b.lastHit<1.3;
  if(ra!==rb||ra&&rb){const tgt=ra?b:a;
   if(tgt.cool<gameT&&!(a.owner&&a.owner.isBosse)&&!(b.owner&&b.owner.isBosse)){
    tgt.cool=gameT+.3;a.lastHit=b.lastHit=gameT;
    if(tgt.owner){scare(tgt.owner);tgt.owner.limp=Math.max(tgt.owner.limp,.7);}
    if(tgt.kind==='bug')sfx.squeak();
    addScore(Math.round(rv*3*(KMULT[tgt.kind]||1)),sp.x,sp.y,{icon:'chain'});
    if(rv>11)shake(8);
   }}
 }
}

/* ---------------- GAME ---------------- */
function reset(){state='play';roundT=0;score=0;combo=0;comboT=0;mult=1;scoreScale=1;ts=1;tsTarget=1;slowT=0;shakeA=0;flash=0;overT=0;towerRebuilds=0;towerDownT=0;newBest=false;camY=0;roundCount++;
 buildWorld();}
function endRound(){state='over';overT=0;sfx.end();slowmo(1.5,.2);slowT=1.5;if(score>best){best=score;newBest=true;try{localStorage.setItem('bosse-best',best);}catch(e){}
  for(let i=0;i<80;i++)particle({x:rnd(100,1180),y:rnd(-100,200),vx:rnd(-1,1),vy:rnd(1,3),life:rnd(2,4),size:rnd(6,12),type:'conf',color:['#eadfc4','#e8782c','#d8402c','#9aa6ae','#a08058'][(Math.random()*5)|0],g:.03,rot:rnd(0,6),vr:rnd(-.3,.3)});sfx.ding();}}

function update(rdt){
 // time scale
 if(slowT>0){slowT-=rdt;if(slowT<=0)tsTarget=1;}
 ts=lerp(ts,tsTarget,clamp(rdt*(tsTarget<ts?30:6),0,1));
 const dt=rdt*ts;gameT+=dt;
 if(state==='play'){roundT+=rdt;if(Math.ceil(ROUND-roundT)<=5&&Math.ceil(ROUND-roundT)!==lastTick&&ROUND-roundT>0){lastTick=Math.ceil(ROUND-roundT);sfx.tick();}
  if(roundT>=ROUND)endRound();}else overT+=rdt;
 jumpReq=Math.max(0,jumpReq-rdt);flopReq=Math.max(0,flopReq-rdt);
 comboT-=rdt;if(comboT<=0&&combo>0){combo=0;mult=1;}
 scoreScale=lerp(scoreScale,1,clamp(rdt*8,0,1));shakeA*=Math.pow(.02,rdt);flash*=Math.pow(.002,rdt);
 solidsCache=Composite.allBodies(world);
 // inputs
 let dir=0;if(state==='play'){if(keys.ArrowLeft||keys.KeyA||touchBtn.left)dir-=1;if(keys.ArrowRight||keys.KeyD||touchBtn.right)dir+=1;}
 const inp={dir,jump:state==='play'&&jumpReq>0,flop:state==='play'&&flopReq>0};
 if(inp.jump)jumpReq=0;if(inp.flop)flopReq=0;
 const steps=Math.max(1,Math.round(rdt*60));
 for(let i=0;i<steps;i++){
  for(const r of people){
   if(r.isBosse){updateRagdoll(r,1/60*Math.max(ts,.2),inp);}
   else{const A=r.ai;A.t-=1/60;if(A.t<=0){A.t=rnd(1,3.5);A.dir=[-1,0,1][(Math.random()*3)|0];}
    A.jt-=1/60;let jump=false;if(A.jt<=0){A.jt=rnd(2,5);jump=Math.random()<.5;}
    if(r.scare>0){A.dir=r.torso.position.x<bosse.torso.position.x?-1:1;}
    const fx=r.torso.position.x-fireX;if(Math.abs(fx)<130&&r.limp<=0)A.dir=fx<0?-1:1;if(r.torso.position.x<80)A.dir=1;if(r.torso.position.x>1200)A.dir=-1;
    updateRagdoll(r,1/60*Math.max(ts,.2),{dir:A.dir,jump:jump||(r.scare>0&&Math.random()<.02),flop:false});}
  }
  for(const b of bugs){if(b.dead)continue;b.hopT-=1/60;if(b.hopT<=0){b.hopT=rnd(.8,2.2);Body.setVelocity(b,{x:rnd(-3,3),y:-rnd(3,5)});}}
  fireKick();
  Engine.update(engine,16.667*ts);
 }
 checkTower(dt);
 // fire particles
 if(Math.random()<.9)particle({x:fireX+rnd(-16,16),y:GY-14,vx:rnd(-.4,.4),vy:rnd(-3.2,-1.5),life:rnd(.4,.8),size:rnd(8,16),type:'flame',color:''});
 if(Math.random()<.08)particle({x:fireX+rnd(-10,10),y:GY-30,vx:rnd(-1,1),vy:rnd(-3,-1),life:rnd(.5,1),size:2.5,type:'spark',color:'#ffb347',g:-.03});
 // particles
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];const k=60*Math.max(dt,rdt*.35);p.t+=Math.max(dt,rdt*.35);p.x+=p.vx*k*.5;p.y+=p.vy*k*.5;p.vy+=p.g*k*.5;if(p.type==='dust'||p.type==='flame'){p.vx*=.97;}if(p.rot!==undefined)p.rot+=p.vr||0;
  if(p.type==='conf'){p.vx=Math.sin(p.t*4+p.rot)*1.2;}
  if(p.t>=p.max)particles.splice(i,1);}
 for(let i=popups.length-1;i>=0;i--){const p=popups[i];p.t+=rdt;p.y-=rdt*26;if(p.t>=p.life)popups.splice(i,1);}
 // camera
 const target=clamp(Math.min(0,bosse.torso.position.y-330),-700,0);camY=lerp(camY,target,clamp(rdt*3,0,1));
 // tower rebuild
 if(towerDownT>0&&gameT-towerDownT>5&&towerRebuilds<4&&state==='play'){towerDownT=0;towerRebuilds++;buildTower();puff(towerX,GY-60,16,'#d6c9b0');stars(towerX,GY-120,8);sfx.boing();}
}
let lastTick=0;
function fireKick(){
 for(const b of dyn){if(b.isStatic||b.fireCool>gameT)continue;const p=b.position;if(Math.abs(p.x-fireX)<38&&p.y>GY-90&&p.y<GY+10){
  b.fireCool=gameT+1.2;const r=b.owner;const grp=r?r.bodies:[b];const recent=grp.some(q=>gameT-q.lastHit<2.5);
  for(const q of grp){setV(q,q.velocity.x+rnd(-3,3),-rnd(13,16));Body.setAngularVelocity(q,rnd(-.3,.3));q.fireCool=gameT+1.2;}
  if(r){r.limp=Math.max(r.limp,1.3);scare(r);}
  for(let i=0;i<14;i++)particle({x:p.x+rnd(-14,14),y:GY-20,vx:rnd(-3,3),vy:rnd(-9,-2),life:rnd(.4,.9),size:rnd(7,15),type:'fire',color:['#f4c860','#e8782c'][(Math.random()*2)|0]});
  sfx.fire();shake(8);
  if(recent||(r&&r.isBosse))addScore(250,p.x,GY-90,{icon:'fire'});
 }}
}
function checkTower(dt){
 if(!towerArmed||!tower)return;
 let upper=0;for(const b of tower.parts){if(b.row>=2&&b.row<=5&&b.position.y<GY-80)upper++;}
 const moved=tower.parts.some(b=>Math.abs(b.velocity.x)>.5||Math.abs(b.velocity.y)>.5||Math.abs(b.angle)>.2);
 const pl=tower.parts.find(b=>b.kind==='plank');if((upper<=1||(pl&&pl.position.y>GY-95))&&moved){towerArmed=false;towerDownT=gameT;
  const x=towerX,y=GY-140;sfx.tower();shake(30);flash=1;slowmo(1.0,.2);
  for(let i=0;i<30;i++)particle({x:x+rnd(-60,60),y:GY-rnd(5,60),vx:rnd(-6,6),vy:rnd(-8,-1),life:rnd(.6,1.4),size:rnd(14,30),type:'dust',color:'#b8aa92'});
  stars(x,y,30);addScore(1000,x,y,{icon:'tower',big:true,size:110,life:2,col:'gold'});
  for(const b of tower.parts){b.lastHit=gameT;}}
}

/* ---------------- DRAW ---------------- */
const OUT='#1d1a1f';
function rr(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function fillStroke(f,lw){ctx.fillStyle=f;ctx.fill();ctx.lineWidth=lw||3;ctx.strokeStyle=OUT;ctx.lineJoin='round';ctx.stroke();}
const skyline=[];(function(){for(let layer=0;layer<2;layer++){let x=-900;while(x<2300){const w=60+srnd()*90,h=(layer?120:200)+srnd()*(layer?200:260);const pts=[];const n=4+((srnd()*4)|0);
 const win=[];for(let i=0;i<14;i++)win.push([srnd(),srnd(),srnd()<.18]);
 skyline.push({layer,x,w,h,jag:Array.from({length:n},()=>srnd()),win});x+=w*(.7+srnd()*.3);}}})();
const stuff={cloud:Array.from({length:6},(_,i)=>({x:srnd()*1600-100,y:60+srnd()*200,w:140+srnd()*180,s:6+srnd()*10})),
 tufts:Array.from({length:60},()=>[srnd()*3600-1200,srnd()]),stones:Array.from({length:30},()=>[srnd()*3600-1200,srnd()*60+14,srnd()*8+3])};
function drawBG(t){
 const g=ctx.createLinearGradient(0,-300,0,GY);g.addColorStop(0,'#1c2733');g.addColorStop(.35,'#35495a');g.addColorStop(.75,'#6a7f88');g.addColorStop(1,'#a89480');
 ctx.fillStyle=g;ctx.fillRect(-2000,-2400,5300,GY+2400);
 // stars up high
 ctx.fillStyle='rgba(235,240,245,.6)';for(let i=0;i<50;i++){const sx=(i*157)%1400-60,sy=-300-((i*91)%500)+((i%5)*60);ctx.fillRect(sx,sy+80,2,2);}
 // sun
 const sg=ctx.createRadialGradient(900,430,20,900,430,420);sg.addColorStop(0,'rgba(240,215,170,.55)');sg.addColorStop(.3,'rgba(220,170,120,.25)');sg.addColorStop(1,'rgba(200,150,110,0)');ctx.fillStyle=sg;ctx.fillRect(300,-100,1200,1100);
 ctx.fillStyle='#d8c6a0';ctx.beginPath();ctx.arc(900,430,70,0,TAU);ctx.fill();
 // clouds
 ctx.fillStyle='rgba(150,165,175,.28)';for(const c of stuff.cloud){const cx=((c.x+t*c.s)%1900)-300;ctx.beginPath();ctx.ellipse(cx,c.y,c.w/2,16,0,0,TAU);ctx.ellipse(cx+c.w*.2,c.y-10,c.w/3,14,0,0,TAU);ctx.fill();}
 // skyline
 for(const L of [0,1]){ctx.fillStyle=L?'#2a3a48':'#43586a';
  for(const b of skyline){if(b.layer!==L)continue;const base=GY-24-(L?0:6);const top=base-b.h;ctx.beginPath();ctx.moveTo(b.x,base);ctx.lineTo(b.x,top+b.jag[0]*40);
   const n=b.jag.length;for(let i=1;i<=n;i++){ctx.lineTo(b.x+b.w*i/n,top+b.jag[i-1]*(L?30:50)+(i%2?16:0));}ctx.lineTo(b.x+b.w,base);ctx.closePath();ctx.fill();
   ctx.fillStyle=L?'rgba(240,170,90,.6)':'rgba(240,170,90,.3)';for(const w of b.win){if(w[2]){ctx.fillRect(b.x+6+w[0]*(b.w-18),top+50+w[1]*(b.h-80),6,8);}}ctx.fillStyle=L?'#2a3a48':'#43586a';}}
 // smoke plumes
 ctx.fillStyle='rgba(40,48,56,.28)';for(let i=0;i<3;i++){const bx=200+i*470;for(let j=0;j<8;j++){const yy=GY-120-j*34-((t*12+i*20)%34);ctx.beginPath();ctx.arc(bx+Math.sin(t*.5+j+i)*14+j*5,yy,10+j*3,0,TAU);ctx.fill();}}
 // far dirt hill
 ctx.fillStyle='#3b4651';ctx.beginPath();ctx.moveTo(-2000,GY);ctx.lineTo(-2000,GY-30);for(let x=-2000;x<=3300;x+=80)ctx.lineTo(x,GY-26-Math.sin(x*.01)*8-Math.sin(x*.027)*6);ctx.lineTo(3300,GY);ctx.fill();
 // fence + wire at back
 ctx.strokeStyle='#2a2630';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-100,GY-52);ctx.lineTo(1400,GY-52);ctx.moveTo(-100,GY-30);ctx.lineTo(1400,GY-30);ctx.stroke();
 for(let x=-60;x<1400;x+=70){rr(x,GY-76,10,70,3);fillStroke('#5a4838',2.5);ctx.fillStyle='rgba(255,255,255,.1)';ctx.fillRect(x+2,GY-72,2,60);}
 // car wreck
 drawCar(1150,GY-6);
 // tent
 drawTent(120,GY-4,1);drawTent(300,GY-4,.75,true);
 // string lights
 ctx.strokeStyle='#2b1b2e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(40,GY-170);ctx.quadraticCurveTo(300,GY-110,560,GY-180);ctx.quadraticCurveTo(820,GY-120,1100,GY-185);ctx.stroke();
 for(let i=0;i<22;i++){const u=i/21;const x=lerp(40,1100,u);const seg=u<.45?0:1;let y;if(u<.5){const q=u/.5;y=(1-q)*(1-q)*(GY-170)+2*q*(1-q)*(GY-110)+q*q*(GY-180);}else{const q=(u-.5)/.5;y=(1-q)*(1-q)*(GY-180)+2*q*(1-q)*(GY-120)+q*q*(GY-185);}
  const xx=u<.5?lerp(40,560,u/.5):lerp(560,1100,(u-.5)/.5);const on=Math.sin(t*3+i*1.7)>-.4;const col='#f0b060';
  ctx.fillStyle=on?col:'#55504c';ctx.beginPath();ctx.arc(xx,y+8,4.5,0,TAU);ctx.fill();if(on){ctx.globalAlpha=.14;ctx.beginPath();ctx.arc(xx,y+8,11,0,TAU);ctx.fill();ctx.globalAlpha=1;}}
 // ground
 const gg=ctx.createLinearGradient(0,GY,0,GY+300);gg.addColorStop(0,'#8e7a62');gg.addColorStop(.12,'#6d5f52');gg.addColorStop(1,'#34302f');ctx.fillStyle=gg;ctx.fillRect(-2000,GY,5300,2000);
 ctx.fillStyle='#a8927a';ctx.fillRect(-2000,GY,5300,6);ctx.fillStyle=OUT;ctx.fillRect(-2000,GY+6,5300,3);
 for(const s of stuff.stones){ctx.fillStyle='rgba(30,26,28,.3)';ctx.beginPath();ctx.ellipse(s[0]%3300,GY+s[1],s[2]*1.5,s[2],0,0,TAU);ctx.fill();}
 ctx.strokeStyle='#6a6c48';ctx.lineWidth=3;ctx.lineCap='round';for(const tf of stuff.tufts){const x=tf[0];ctx.beginPath();ctx.moveTo(x,GY+2);ctx.lineTo(x-4,GY-8-tf[1]*8);ctx.moveTo(x,GY+2);ctx.lineTo(x+1,GY-12-tf[1]*8);ctx.moveTo(x,GY+2);ctx.lineTo(x+5,GY-7-tf[1]*8);ctx.stroke();}ctx.lineCap='butt';
}
function drawTent(x,y,s,alt){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.beginPath();ctx.moveTo(-90,0);ctx.lineTo(0,-110);ctx.lineTo(90,0);ctx.closePath();fillStroke(alt?'#7d8466':'#b0a080',3.5);
 ctx.beginPath();ctx.moveTo(-26,0);ctx.lineTo(0,-60);ctx.lineTo(26,0);ctx.closePath();fillStroke('#2a2630',3);
 ctx.fillStyle='rgba(255,255,255,.15)';ctx.beginPath();ctx.moveTo(-70,-20);ctx.lineTo(0,-100);ctx.lineTo(-20,-20);ctx.fill();ctx.restore();}
function drawCar(x,y){ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.roundRect(-100,-52,200,38,10);fillStroke('#7a4a3a',3.5);ctx.beginPath();ctx.moveTo(-60,-52);ctx.lineTo(-40,-86);ctx.lineTo(40,-86);ctx.lineTo(66,-52);ctx.closePath();fillStroke('#8c5a46',3.5);
 ctx.fillStyle='#5d7684';ctx.beginPath();ctx.moveTo(-48,-56);ctx.lineTo(-34,-80);ctx.lineTo(-4,-80);ctx.lineTo(-4,-56);ctx.fill();ctx.beginPath();ctx.moveTo(4,-56);ctx.lineTo(4,-80);ctx.lineTo(36,-80);ctx.lineTo(54,-56);ctx.fill();
 for(const wx of [-58,58]){ctx.beginPath();ctx.arc(wx,-12,20,0,TAU);fillStroke('#2a2030',3);ctx.beginPath();ctx.arc(wx,-12,8,0,TAU);fillStroke('#aaa',2);}ctx.restore();}

function drawShadow(x,bottom,w){const d=clamp((GY-bottom)/260,0,1);const a=1-d*.8;if(a<=.05)return;
 ctx.save();ctx.translate(x,GY+6);ctx.scale(1,.16);
 let g=ctx.createRadialGradient(0,0,0,0,0,w*(1+d*.5));g.addColorStop(0,'rgba(15,12,18,'+(.55*a)+')');g.addColorStop(.6,'rgba(15,12,18,'+(.25*a)+')');g.addColorStop(1,'rgba(15,12,18,0)');
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,w*(1+d*.5),0,TAU);ctx.fill();ctx.restore();}

function drawCrate(b){const w=b.w,h=b.h;ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);
 rr(-w/2,-h/2,w,h,4);fillStroke('#a08058',3);ctx.strokeStyle='#6a5236';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-w/2+3,-h/2+3);ctx.lineTo(w/2-3,h/2-3);ctx.moveTo(w/2-3,-h/2+3);ctx.lineTo(-w/2+3,h/2-3);ctx.stroke();
 ctx.strokeRect(-w/2+5,-h/2+5,w-10,h-10);ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(-w/2+4,-h/2+3,w-8,4);ctx.restore();}
function drawPlank(b){ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);rr(-b.w/2,-b.h/2,b.w,b.h,3);fillStroke('#8e6f4c',3);ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(-b.w/2+4,-b.h/2+2,b.w-8,2);ctx.restore();}
function drawFlag(b){ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);rr(-3,-32,6,64,2);fillStroke('#5a4838',2.5);
 const w=Math.sin(gameT*8)*4;ctx.beginPath();ctx.moveTo(3,-30);ctx.quadraticCurveTo(18,-34+w,32,-26);ctx.quadraticCurveTo(20,-18-w,32,-10);ctx.lineTo(3,-8);ctx.closePath();fillStroke('#d8402c',2.5);ctx.restore();}
function drawBarrel(b){const w=b.w,h=b.h;ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);
 const col=b.explosive?'#c8421e':'#8a5c42',dark=b.explosive?'#6e2410':'#4a3428';
 ctx.beginPath();ctx.moveTo(-w/2+4,-h/2);ctx.quadraticCurveTo(-w/2-5,0,-w/2+4,h/2);ctx.lineTo(w/2-4,h/2);ctx.quadraticCurveTo(w/2+5,0,w/2-4,-h/2);ctx.closePath();fillStroke(col,3);
 ctx.fillStyle=dark;ctx.fillRect(-w/2,-h/2+9,w,6);ctx.fillRect(-w/2,h/2-15,w,6);ctx.strokeStyle=OUT;ctx.lineWidth=2;ctx.strokeRect(-w/2,-h/2+9,w,6);ctx.strokeRect(-w/2,h/2-15,w,6);
 ctx.fillStyle='rgba(255,255,255,.3)';ctx.fillRect(-w/2+6,-h/2+3,5,h-6);
 if(b.explosive){ctx.fillStyle='#f0c050';ctx.beginPath();ctx.moveTo(0,-9);ctx.quadraticCurveTo(10,2,3,10);ctx.quadraticCurveTo(0,6,-3,10);ctx.quadraticCurveTo(-10,2,0,-9);ctx.fill();ctx.strokeStyle=OUT;ctx.lineWidth=1.5;ctx.stroke();}
 ctx.restore();}
function drawTyre(b){const r=b.rad;ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);ctx.beginPath();ctx.arc(0,0,r,0,TAU);fillStroke('#2a2a2e',3.5);
 ctx.strokeStyle='#46464c';ctx.lineWidth=3;for(let i=0;i<12;i++){const a=i/12*TAU;ctx.beginPath();ctx.moveTo(Math.cos(a)*(r-2),Math.sin(a)*(r-2));ctx.lineTo(Math.cos(a)*(r-7),Math.sin(a)*(r-7));ctx.stroke();}
 ctx.beginPath();ctx.arc(0,0,r*.45,0,TAU);fillStroke('#9a9a9e',2.5);ctx.beginPath();ctx.arc(0,0,r*.15,0,TAU);fillStroke('#5e5e64',2);
 ctx.fillStyle='rgba(255,255,255,.25)';ctx.beginPath();ctx.arc(-r*.45,-r*.5,4,0,TAU);ctx.fill();ctx.restore();}
function drawBug(b){ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle*.4);const hue=b.hue;
 ctx.strokeStyle=OUT;ctx.lineWidth=2.5;for(let i=-1;i<=1;i++){const w=Math.sin(gameT*14+i*2)*3;ctx.beginPath();ctx.moveTo(i*5,5);ctx.lineTo(i*9-8,14+w);ctx.moveTo(i*5,5);ctx.lineTo(i*9+8,14-w);ctx.stroke();}
 ctx.beginPath();ctx.moveTo(-4,-8);ctx.lineTo(-9,-19);ctx.moveTo(4,-8);ctx.lineTo(9,-19);ctx.stroke();
 ctx.beginPath();ctx.ellipse(0,0,13,10.5,0,0,TAU);fillStroke('hsl('+hue+',42%,46%)',3);ctx.fillStyle='hsl('+hue+',45%,26%)';for(const [px,py] of [[-5,-2],[4,-4],[3,4]]){ctx.beginPath();ctx.arc(px,py,2.4,0,TAU);ctx.fill();}
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-4,-7,3.6,0,TAU);ctx.arc(4,-7,3.6,0,TAU);ctx.fill();ctx.fillStyle=OUT;ctx.beginPath();ctx.arc(-3.5,-7,1.6,0,TAU);ctx.arc(4.5,-7,1.6,0,TAU);ctx.fill();ctx.restore();}

function limb(b,w,h,col,boot){ctx.save();ctx.translate(b.position.x,b.position.y);ctx.rotate(b.angle);rr(-w/2,-h/2,w,h,w*.45);fillStroke(col,3);
 if(boot){ctx.beginPath();ctx.roundRect(-w/2-1.5,h/2-w*.9,w+3,w*.9+1,w*.4);fillStroke(boot,3);}ctx.restore();}
function drawRagdoll(r){const st=r.style,s=r.s,f=r.face;
 limb(r.armL,10*s,30*s,st.skin);
 limb(r.legL,13*s,36*s,st.pants,'#2a2628');limb(r.legR,13*s,36*s,st.pants,'#2a2628');
 // torso
 ctx.save();ctx.translate(r.torso.position.x,r.torso.position.y);ctx.rotate(r.torso.angle);rr(-14*s,-21*s,28*s,42*s,9*s);fillStroke(st.shirt,3);
 ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-10*s,-17*s,5*s,26*s);ctx.fillStyle='#3b2f2a';ctx.fillRect(-14*s,10*s,28*s,5*s);ctx.fillStyle='#b8a070';ctx.fillRect(-3*s,10*s,6*s,5*s);
 if(r.isBosse){ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-14*s,-6*s);ctx.lineTo(14*s,-6*s);ctx.stroke();}
 ctx.restore();
 // head
 const h=r.head;ctx.save();ctx.translate(h.position.x,h.position.y);ctx.rotate(h.angle);const hr=17*s;
 const stunned=r.limp>.25&&!r.flop,butt=r.flop>0;
 if(st.hair&&r.isBosse){// back hair spikes
  ctx.beginPath();ctx.moveTo(-hr,-2);for(let i=0;i<7;i++){const a=Math.PI+i/6*Math.PI;const rad=hr*(i%2?1.55:1.9);ctx.lineTo(Math.cos(a)*(hr*.98)+0,Math.sin(a)*(hr*.98));ctx.lineTo(Math.cos(a+.2)*rad*.9,Math.sin(a+.2)*rad);}ctx.lineTo(hr,-2);ctx.closePath();fillStroke(st.hair,3);}
 ctx.beginPath();ctx.arc(0,0,hr,0,TAU);fillStroke(st.skin,3);
 if(!r.isBosse){ctx.beginPath();ctx.arc(0,-1,hr+1,Math.PI*1.02,TAU*.995);ctx.lineTo(hr*.7,-hr*.45);ctx.quadraticCurveTo(0,-hr*.8,-hr*.7,-hr*.45);ctx.closePath();fillStroke(st.hair,3);}
 else{ctx.beginPath();ctx.moveTo(-hr,-hr*.25);ctx.quadraticCurveTo(0,-hr*1.25,hr,-hr*.25);ctx.lineTo(hr,-hr*.55);ctx.quadraticCurveTo(0,-hr*1.55,-hr,-hr*.55);ctx.closePath();fillStroke(st.hair,2.5);
  // headband
  ctx.save();ctx.beginPath();ctx.rect(-hr-2,-hr*.5,hr*2+4,hr*.34);fillStroke(st.band,3);ctx.restore();
  // tails
  const sw=Math.sin(gameT*10)*.3-f*(Math.abs(r.torso.velocity.x)*.08);ctx.save();ctx.translate(-f*hr,-hr*.33);ctx.rotate(-f*(.5+sw));for(const o of [0,.5]){ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-f*(14+o*3)*s,(o*10-4)*s+Math.sin(gameT*14+o)*3);ctx.lineTo(-f*(2),(o*10+4)*s);ctx.closePath();fillStroke(st.band,2.2);}ctx.restore();}
 // face
 const ex=f*hr*.22;ctx.fillStyle='#fff';
 if(stunned){for(const sx of [-1,1]){ctx.beginPath();ctx.arc(ex+sx*hr*.38,hr*.02,hr*.3,0,TAU);fillStroke('#fff',2);ctx.strokeStyle=OUT;ctx.lineWidth=1.8;ctx.beginPath();for(let a=0;a<14;a+=.4){const rr_=a*.55;const px=ex+sx*hr*.38+Math.cos(a+gameT*10)*rr_,py=hr*.02+Math.sin(a+gameT*10)*rr_;a?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.stroke();}}
 else{const vx=clamp(r.head.velocity.x*.3,-2,2),vy=clamp(r.head.velocity.y*.3,-2,2);const big=r.shout>0||r.scare>0;
  for(const sx of [-1,1]){ctx.beginPath();ctx.arc(ex+sx*hr*.38,hr*.02,hr*(big?.34:.28),0,TAU);fillStroke('#fff',2);ctx.fillStyle=OUT;ctx.beginPath();ctx.arc(ex+sx*hr*.38+vx+f*1.2,hr*.02+vy,hr*(big?.12:.15),0,TAU);ctx.fill();}
  if(butt){ctx.strokeStyle=OUT;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ex-hr*.75,-hr*.18-3);ctx.lineTo(ex-hr*.1,hr*.02-3);ctx.moveTo(ex+hr*.75,-hr*.18-3);ctx.lineTo(ex+hr*.1,hr*.02-3);ctx.stroke();}}
 // mouth
 ctx.fillStyle='#4a1a1e';ctx.strokeStyle=OUT;ctx.lineWidth=2.2;
 if(stunned||r.scare>0||r.shout>0||butt){ctx.beginPath();ctx.ellipse(ex*.8,hr*.55,hr*.24,hr*(.24+.12*Math.abs(Math.sin(gameT*20))),0,0,TAU);ctx.fill();ctx.stroke();}
 else{ctx.beginPath();ctx.arc(ex*.8,hr*.28,hr*.28,.15,Math.PI-.15);ctx.stroke();}
 ctx.restore();
 limb(r.armR,10*s,30*s,st.skin);
 // shout bubble
 if(r.shout>0&&!r.isBosse){const a=clamp(r.shout*3,0,1);ctx.save();ctx.globalAlpha=a;ctx.translate(h.position.x+f*24,h.position.y-38+(1-r.shout)*-8);const sc2=1+Math.sin(gameT*30)*.06;ctx.scale(sc2,sc2);rr(-16,-16,32,28,9);fillStroke('#fff',2.5);ctx.beginPath();ctx.moveTo(-6,12);ctx.lineTo(-10,20);ctx.lineTo(2,12);ctx.fill();ctx.fillStyle='#d8402c';ctx.fillRect(-3,-11,6,13);ctx.beginPath();ctx.arc(0,7,3.2,0,TAU);ctx.fill();ctx.restore();}
}

function drawIcon(name,x,y,s){ctx.save();ctx.translate(x,y);ctx.scale(s,s);
 if(name==='tower'){for(const [px,py,rot] of [[-14,6,.2],[8,10,-.3],[-2,-6,.5],[12,-8,.1],[-18,-12,-.4]]){ctx.save();ctx.translate(px,py);ctx.rotate(rot);rr(-8,-8,16,16,2);fillStroke('#a08058',2.5);ctx.restore();}}
 else if(name==='boom'){ctx.beginPath();for(let i=0;i<16;i++){const a=i/16*TAU,r=i%2?12:24;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();fillStroke('#eadfc4',2.5);ctx.beginPath();for(let i=0;i<12;i++){const a=i/12*TAU+.2,r=i%2?5:13;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();fillStroke('#e8782c',2);}
 else if(name==='fire'){ctx.beginPath();ctx.moveTo(0,-20);ctx.quadraticCurveTo(18,0,10,14);ctx.quadraticCurveTo(0,22,-10,14);ctx.quadraticCurveTo(-18,0,0,-20);fillStroke('#e8782c',2.5);ctx.beginPath();ctx.moveTo(0,-4);ctx.quadraticCurveTo(8,6,3,13);ctx.quadraticCurveTo(-6,13,-5,6);ctx.fillStyle='#f4c860';ctx.fill();}
 else if(name==='bug'){ctx.beginPath();ctx.ellipse(0,0,13,10,0,0,TAU);fillStroke('#8a9a4a',2.5);ctx.fillStyle=OUT;ctx.beginPath();ctx.arc(-4,-2,2,0,TAU);ctx.arc(4,-2,2,0,TAU);ctx.fill();}
 else if(name==='star'||name==='chain'){ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i/10*TAU,r=i%2?8:18;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();fillStroke(name==='chain'?'#9aa6ae':'#eadfc4',2.5);}
 ctx.restore();}
function easeBack(t){const c=1.9;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2);}
function drawPopups(){ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 for(const p of popups){const k=p.t/p.life;const sc=easeBack(clamp(p.t*6,0,1))*(k>.75?1-(k-.75)*2:1);const a=clamp((1-k)*3,0,1);
  ctx.save();ctx.globalAlpha=a;ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.scale(sc,sc);
  ctx.font='900 '+p.size+'px "Arial Black",Impact,sans-serif';
  const tw=ctx.measureText(p.text).width;let ix=0;
  if(p.icon){const is=p.size/36;drawIcon(p.icon,-tw/2-is*22,0,is*(p.big?1.5:1));ix=0;}
  const g=ctx.createLinearGradient(0,-p.size/2,0,p.size/2);
  if(p.col==='hot'){g.addColorStop(0,'#f09040');g.addColorStop(1,'#d8541c');}else if(p.col==='gold'){g.addColorStop(0,'#f4a050');g.addColorStop(1,'#e0641c');}else{g.addColorStop(0,'#f6eedd');g.addColorStop(1,'#dccfae');}
  ctx.lineWidth=Math.max(5,p.size/6);ctx.strokeStyle=OUT;ctx.strokeText(p.text,ix,0);ctx.fillStyle=g;ctx.fillText(p.text,ix,0);ctx.restore();}}
function drawParticles(){for(const p of particles){const k=p.t/p.max;ctx.save();ctx.translate(p.x,p.y);
  if(p.type==='dust'){ctx.globalAlpha=(1-k)*.7;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(0,0,p.size*(.6+k),0,TAU);ctx.fill();}
  else if(p.type==='spark'){ctx.globalAlpha=1-k;ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size);}
  else if(p.type==='star'){ctx.globalAlpha=1-k;ctx.rotate(p.rot);ctx.beginPath();for(let i=0;i<8;i++){const a=i/8*TAU,r=i%2?p.size*.4:p.size;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();fillStroke(p.color,1.5);}
  else if(p.type==='fire'){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-k)*.9;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(0,0,p.size*(1-k*.6),0,TAU);ctx.fill();}
  else if(p.type==='flame'){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-k)*.8;const c=k<.3?'#f6d070':k<.6?'#e8782c':'#a83a1c';ctx.fillStyle=c;ctx.beginPath();ctx.arc(0,0,p.size*(1-k*.8),0,TAU);ctx.fill();}
  else if(p.type==='conf'){ctx.rotate(p.rot);ctx.globalAlpha=1-k*k;ctx.fillStyle=p.color;ctx.fillRect(-5,-3,10,6);}
  ctx.restore();}}
function drawFire(){const x=fireX,y=GY;const gl=ctx.createRadialGradient(x,y-20,10,x,y-20,200);gl.addColorStop(0,'rgba(240,140,50,.5)');gl.addColorStop(.5,'rgba(220,110,40,.18)');gl.addColorStop(1,'rgba(220,110,40,0)');ctx.fillStyle=gl;ctx.fillRect(x-260,y-280,520,340);
 ctx.save();ctx.translate(x,y);for(const a of [-.4,.4]){ctx.save();ctx.rotate(a);rr(-34,-14,68,14,6);fillStroke('#5a4030',3);ctx.restore();}
 for(let i=-2;i<=2;i++){ctx.beginPath();ctx.ellipse(i*20,-2,11,8,0,0,TAU);fillStroke('#7c7e82',2.5);}ctx.restore();}
function drawArrows(){ // hint icons: only until first input
 if(firstInput)return;const a=.6+.4*Math.sin(gameT*5);ctx.save();ctx.globalAlpha=a;
 const bx=bosse.torso.position.x,by=GY-190;
 for(const d of [-1,1]){ctx.save();ctx.translate(bx+d*70,by);rr(-26,-26,52,52,10);fillStroke('#eadfc4',3);ctx.fillStyle=OUT;ctx.beginPath();ctx.moveTo(d*12,0);ctx.lineTo(-d*8,-12);ctx.lineTo(-d*8,12);ctx.fill();ctx.restore();}
 ctx.save();ctx.translate(bx,by-60+Math.sin(gameT*6)*3);rr(-70,-18,140,36,10);fillStroke('#eadfc4',3);ctx.fillStyle='#e8782c';ctx.beginPath();ctx.arc(0,0,8,0,TAU);ctx.fill();ctx.restore();ctx.restore();}
function drawHUD(){
 ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineJoin='round';
 // score
 ctx.save();ctx.translate(34,52);ctx.scale(scoreScale,scoreScale);ctx.font='900 58px "Arial Black",Impact,sans-serif';
 ctx.lineWidth=10;ctx.strokeStyle=OUT;const st=''+score;ctx.strokeText(st,0,0);const g=ctx.createLinearGradient(0,-28,0,28);g.addColorStop(0,'#f6eedd');g.addColorStop(1,'#dccfae');ctx.fillStyle=g;ctx.fillText(st,0,0);ctx.restore();
 // combo
 if(combo>0&&state==='play'){const k=clamp(comboT/2.6,0,1);ctx.save();ctx.translate(34,112);const pulse=1+Math.sin(gameT*14)*.04*mult;ctx.scale(pulse,pulse);rr(0,-18,150,36,18);fillStroke('rgba(29,26,31,.75)',3);
  ctx.beginPath();ctx.roundRect(5,-13,140*k,26,13);ctx.fillStyle=mult>5?'#d8541c':mult>2?'#e8782c':'#c9a060';ctx.fill();
  ctx.font='900 24px "Arial Black",Impact,sans-serif';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle=OUT;ctx.strokeText('x'+mult,75,1);ctx.fillStyle='#fff';ctx.fillText('x'+mult,75,1);ctx.restore();}
 // timer bar
 const t=clamp(1-roundT/ROUND,0,1),bw=420,bx=(W-bw)/2;const low=ROUND-roundT<10;
 ctx.save();ctx.translate(0,low?Math.sin(gameT*30)*1.5:0);rr(bx,16,bw,22,11);fillStroke('rgba(29,26,31,.8)',3);
 ctx.beginPath();ctx.roundRect(bx+4,20,Math.max(0,(bw-8)*t),14,7);ctx.fillStyle=low?'#d8402c':'#d8a860';ctx.fill();ctx.restore();
 // best
 ctx.textAlign='right';ctx.font='900 24px "Arial Black",Impact,sans-serif';ctx.lineWidth=6;ctx.strokeStyle=OUT;ctx.strokeText(''+Math.max(best,score),W-80,34);ctx.fillStyle='#eadfc4';ctx.fillText(''+Math.max(best,score),W-80,34);
 ctx.save();ctx.translate(W-48,34);ctx.beginPath();ctx.moveTo(-14,8);ctx.lineTo(-16,-8);ctx.lineTo(-7,-1);ctx.lineTo(0,-12);ctx.lineTo(7,-1);ctx.lineTo(16,-8);ctx.lineTo(14,8);ctx.closePath();fillStroke('#e8a850',2.5);ctx.restore();
 // touch buttons
 if(touchMode){for(const b of btns){if(b.id==='redo')continue;const on=(b.id==='left'&&touchBtn.left)||(b.id==='right'&&touchBtn.right);ctx.save();ctx.globalAlpha=on?.9:.55;rr(b.x,b.y,b.w,b.h,28);fillStroke('#eadfc4',4);ctx.fillStyle=OUT;ctx.translate(b.x+b.w/2,b.y+b.h/2);
   if(b.id==='left'){ctx.beginPath();ctx.moveTo(-24,0);ctx.lineTo(16,-26);ctx.lineTo(16,26);ctx.fill();}else if(b.id==='right'){ctx.beginPath();ctx.moveTo(24,0);ctx.lineTo(-16,-26);ctx.lineTo(-16,26);ctx.fill();}
   else if(b.id==='jump'){ctx.beginPath();ctx.moveTo(0,-26);ctx.lineTo(26,14);ctx.lineTo(-26,14);ctx.fill();}else{ctx.beginPath();ctx.arc(0,0,26,0,TAU);ctx.fill();ctx.fillStyle='#e8782c';ctx.beginPath();ctx.arc(0,0,12,0,TAU);ctx.fill();}ctx.restore();}
  ctx.save();ctx.translate(1215,65);ctx.globalAlpha=.7;ctx.beginPath();ctx.arc(0,0,30,0,TAU);fillStroke('#eadfc4',4);ctx.strokeStyle=OUT;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,13,.6,TAU-.5);ctx.stroke();ctx.restore();}
}
function drawOver(){const a=clamp((overT-.5)*2,0,1);if(a<=0)return;ctx.save();ctx.globalAlpha=a*.65;ctx.fillStyle='#10151c';ctx.fillRect(-2000,-3000,5300,6000);ctx.restore();
 ctx.save();ctx.globalAlpha=a;ctx.translate(W/2,H/2-30);const pop=easeBack(clamp((overT-.6)*3,0,1));ctx.scale(pop,pop);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 const shown=Math.round(score*clamp((overT-.7)/1.0,0,1));ctx.font='900 160px "Arial Black",Impact,sans-serif';ctx.lineWidth=22;ctx.strokeStyle=OUT;ctx.strokeText(''+shown,0,0);
 const g=ctx.createLinearGradient(0,-80,0,80);g.addColorStop(0,'#f6eedd');g.addColorStop(1,'#dccfae');ctx.fillStyle=g;ctx.fillText(''+shown,0,0);
 if(newBest&&overT>1.7){ctx.save();ctx.translate(0,-140+Math.sin(gameT*6)*6);ctx.scale(3,3);ctx.beginPath();ctx.moveTo(-14,8);ctx.lineTo(-16,-8);ctx.lineTo(-7,-1);ctx.lineTo(0,-14);ctx.lineTo(7,-1);ctx.lineTo(16,-8);ctx.lineTo(14,8);ctx.closePath();fillStroke('#e8a850',2.5);ctx.restore();}
 else{ctx.font='900 44px "Arial Black",Impact,sans-serif';ctx.lineWidth=9;ctx.strokeText(''+best,50,150);ctx.fillStyle='#eadfc4';ctx.fillText(''+best,50,150);ctx.save();ctx.translate(-30,150);ctx.scale(1.8,1.8);ctx.beginPath();ctx.moveTo(-14,8);ctx.lineTo(-16,-8);ctx.lineTo(-7,-1);ctx.lineTo(0,-12);ctx.lineTo(7,-1);ctx.lineTo(16,-8);ctx.lineTo(14,8);ctx.closePath();fillStroke('#e8a850',2.5);ctx.restore();}
 if(overT>1.2){const bp=1+Math.sin(gameT*8)*.08;ctx.save();ctx.translate(0,260);ctx.scale(bp,bp);ctx.beginPath();ctx.arc(0,0,44,0,TAU);fillStroke('#e8782c',5);ctx.strokeStyle=OUT;ctx.lineWidth=9;ctx.lineCap='round';ctx.beginPath();ctx.arc(0,0,20,.7,TAU-.5);ctx.stroke();ctx.fillStyle=OUT;ctx.beginPath();ctx.moveTo(24,-18);ctx.lineTo(30,6);ctx.lineTo(8,0);ctx.fill();ctx.restore();}
 ctx.restore();}

function render(){
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#1c2733';ctx.fillRect(0,0,cv.width,cv.height);
 ctx.setTransform(sc,0,0,sc,ox,oy);ctx.save();
 ctx.beginPath();ctx.rect(-2000,-3000,5300,6000);ctx.clip();
 const sx=(Math.random()-.5)*shakeA*2,sy=(Math.random()-.5)*shakeA*2;
 ctx.translate(sx,sy-camY);
 drawBG(gameT);
 for(const b of dyn){if(b.isStatic)continue;if(b.kind==='crate'||b.kind==='plank'||b.kind==='barrel'||b.kind==='bug')drawShadow(b.position.x,b.position.y+(b.h||20)/2,(b.w||26)*.9);if(b.kind==='tyre')drawShadow(b.position.x,b.position.y+27,38);}
 for(const r of people){drawShadow((r.legL.position.x+r.legR.position.x)/2,Math.max(r.legL.position.y,r.legR.position.y)+16*r.s,28*r.s);}
 drawFire();
 for(const b of dyn){switch(b.kind){case'crate':drawCrate(b);break;case'plank':drawPlank(b);break;case'flag':drawFlag(b);break;case'barrel':drawBarrel(b);break;case'tyre':drawTyre(b);break;case'bug':drawBug(b);break;}}
 for(const r of people)if(!r.isBosse)drawRagdoll(r);
 drawRagdoll(bosse);
 drawArrows();
 drawParticles();
 drawPopups();
 ctx.restore();
 // HUD (screen-fixed in world space)
 ctx.setTransform(sc,0,0,sc,ox,oy);
 drawHUD();
 if(state==='over')drawOver();
 // flash + vignette
 ctx.setTransform(1,0,0,1,0,0);
 if(flash>.01){ctx.fillStyle='rgba(255,255,255,'+Math.min(.7,flash*.6)+')';ctx.fillRect(0,0,cv.width,cv.height);}
 const vg=ctx.createRadialGradient(cv.width/2,cv.height/2,Math.min(cv.width,cv.height)*.4,cv.width/2,cv.height/2,Math.max(cv.width,cv.height)*.75);vg.addColorStop(0,'rgba(10,18,30,0)');vg.addColorStop(1,'rgba(10,18,30,.5)');ctx.fillStyle=vg;ctx.fillRect(0,0,cv.width,cv.height);
}

let last=performance.now();
function frame(t){const rdt=Math.min(.05,Math.max(.001,(t-last)/1000));last=t;try{update(rdt);render();}catch(e){console.error(e);}requestAnimationFrame(frame);}
reset();requestAnimationFrame(frame);
window.__stack={get state(){return state;},get score(){return score;},get combo(){return combo;},get bosse(){return {x:bosse.torso.position.x,y:bosse.torso.position.y};},
 get towerStanding(){return tower?tower.parts.filter(b=>b.row>=2&&b.row<=5&&b.position.y<GY-80).length:0;},get towerArmed(){return towerArmed;},
 props(){return dyn.filter(b=>['crate','barrel','tyre','bug','plank'].includes(b.kind)).map(b=>({k:b.kind,x:b.position.x,y:b.position.y,a:b.angle}));},
 get evLog(){return evLog;},get best(){return best;},get roundT(){return roundT;},set roundT(v){roundT=v;},get ts(){return ts;},
 people(){return people.map(r=>({x:r.torso.position.x,y:r.torso.position.y,a:r.torso.angle}));}};
