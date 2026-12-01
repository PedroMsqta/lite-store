(function(){
if(!window.THREE||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var c=document.createElement('canvas');
c.id='lite3d';
document.body.insertBefore(c,document.body.firstChild);
var R=new THREE.WebGLRenderer({canvas:c,alpha:true,antialias:true});
R.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?1.5:2));
var S=new THREE.Scene(),C=new THREE.PerspectiveCamera(55,1,.1,100);
C.position.z=14;
var lm=new THREE.LineBasicMaterial({color:0x0a0a0a,transparent:true,opacity:.6});
function part(g,x,y,z,rx,ry,rz){var m=new THREE.LineSegments(new THREE.EdgesGeometry(g),lm);m.position.set(x||0,y||0,z||0);m.rotation.set(rx||0,ry||0,rz||0);return m}
function B(w,h,d){return new THREE.BoxGeometry(w,h,d)}
var mk=[
function(){var g=new THREE.Group();g.add(part(B(1.3,.22,.22),-1.5,.5,0,0,0,.75),part(B(1.3,.22,.22),-1.5,-.5,0,0,0,-.75),part(B(.22,2,.22),0,0,0,0,0,.3),part(B(1.3,.22,.22),1.5,.5,0,0,0,-.75),part(B(1.3,.22,.22),1.5,-.5,0,0,0,.75));return g},
function(){var g=new THREE.Group();g.add(part(B(2,1.5,1.3)),part(B(.35,.35,.2),-.5,.15,.7),part(B(.35,.35,.2),.5,.15,.7),part(B(.8,.15,.2),0,-.4,.7),part(new THREE.CylinderGeometry(.06,.06,.7,6),0,1.1,0),part(B(.3,.3,.3),0,1.55,0),part(B(.2,.6,.5),-1.1,0,0),part(B(.2,.6,.5),1.1,0,0));return g},
function(){var g=new THREE.Group();g.add(part(B(3.2,2.2,.15)),part(B(3.2,.4,.2),0,.9,0),part(B(.2,.2,.25),-1.3,.9,0),part(B(.2,.2,.25),-.95,.9,0),part(B(.2,.2,.25),-.6,.9,0),part(B(2.6,.2,.2),0,.2,0),part(B(1.8,.2,.2),-.4,-.3,0),part(B(2.2,.2,.2),-.2,-.7,0));return g},
function(){var g=new THREE.Group();g.add(part(new THREE.TorusGeometry(1.1,.05,4,24)),part(B(.15,.7,.15),0,1.3,0),part(B(.15,.7,.15),0,-1.3,0),part(B(.7,.15,.15),1.3,0,0),part(B(.7,.15,.15),-1.3,0,0),part(B(.2,.2,.2)));return g},
function(){var g=new THREE.Group();g.add(part(new THREE.CylinderGeometry(1,1,.4,12)),part(new THREE.CylinderGeometry(.4,.4,.5,8)));for(var i=0;i<6;i++){var a=i*Math.PI/3;g.add(part(B(.5,.4,.5),Math.cos(a)*1.25,0,Math.sin(a)*1.25,0,-a,0))}return g}
];
var ms=[],N=innerWidth<700?9:15;
for(var i=0;i<N;i++){var m=mk[i%5]();m.position.set((Math.random()-.5)*26,(Math.random()-.5)*24,(Math.random()-.5)*10-2);m.scale.setScalar(.7+Math.random()*.5);m.userData={s:Math.random()*.012+.003,o:Math.random()*6};S.add(m);ms.push(m)}
function rs(){R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()}
rs();
addEventListener('resize',rs);
var mx=0,my=0;
addEventListener('pointermove',function(e){mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});
function loop(t){
if(document.hidden){requestAnimationFrame(loop);return}
t*=.001;
ms.forEach(function(m){m.rotation.x+=m.userData.s;m.rotation.y+=m.userData.s*1.4;m.position.y+=Math.sin(t+m.userData.o)*.004});
C.position.x+=(mx*4-C.position.x)*.04;
C.position.y+=(-my*3-scrollY*.004-C.position.y)*.06;
R.render(S,C);
requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
})();
