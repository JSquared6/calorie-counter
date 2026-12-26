/* The welcome page only: the dinner dial and the ruler. Nothing is saved, and nothing here touches the app's data. */
'use strict';
const $=id=>document.getElementById(id),f=n=>Math.round(n).toLocaleString('en-US');
// dinner on the dial: the day so far matches the app's sample day; food numbers are the app's own
const T=[2100,140,220,70],SO=[719,50,111,9],C=['','p','c','f'],N=['Calories','Protein','Carbs','Fat'];
const F=[['Salmon, 4 oz',[233,25,0,14]],['Spaghetti, meat sauce',[308,15,48,7]],['Two tacos',[568,24,44,33]],['Chili with beans',[259,18,26,10]],['An apple',[95,1,25,0]],['Scoop of ice cream',[265,4,32,14]]];
const on=new Set();
$('macs').innerHTML=[1,2,3].map(i=>`<div>${N[i]}<br><span class="g"><b></b> / ${T[i]} g</span><i><s class="c-${C[i]}"></s></i></div>`).join('');
$('foods').innerHTML=F.map((x,i)=>`<button type="button" data-i="${i}" aria-pressed="false">${x[0]}<span>${x[1][0]}</span></button>`).join('');
function dial(){const t=SO.map((v,i)=>v+[...on].reduce((a,k)=>a+F[k][1][i],0)),l=T[0]-t[0];
 $('arc').style.strokeDasharray=Math.min(100,t[0]/T[0]*100)+' 200';
 $('left').textContent=f(Math.abs(l));$('words').textContent=l<0?'calories over 2,100':'calories left of 2,100';
 [...$('macs').children].forEach((d,i)=>{d.querySelector('b').textContent=t[i+1];d.querySelector('s').style.width=Math.min(100,t[i+1]/T[i+1]*100)+'%'})}
$('foods').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i;on.has(i)?on.delete(i):on.add(i);b.setAttribute('aria-pressed',on.has(i));dial()});
dial();

// the ruler: quarter cups from 1/4 to 4; scrolling, a click or an arrow key moves it
const R=$('ruler'),W=20,O=[166,5.9,28.1,3.5],n=15;let pos=-1;
R.innerHTML=Array.from({length:n+1},(_,i)=>`<i data-i="${i}"${(i+1)%4?'':` class="M"><b>${(i+1)/4}</b`}></i>`).join('');
$('nut').innerHTML=N.map((x,i)=>`<div><b></b>${x}${i?`<i><s class="c-${C[i]}"></s></i>`:''}</div>`).join('');
function amt(i){i=Math.max(0,Math.min(n,i));if(i===pos)return;pos=i;const q=(i+1)/4,u=q>1?'cups':'cup';
 $('q').textContent=q;$('unit').textContent=u;R.setAttribute('aria-valuenow',q);R.setAttribute('aria-valuetext',`${q} ${u}, ${f(O[0]*q)} calories`);
 [...$('nut').children].forEach((d,k)=>{d.querySelector('b').textContent=f(O[k]*q)+(k?' g':'');if(k)d.querySelector('s').style.width=Math.min(100,O[k]*q/T[k]*100)+'%'})}
const go=i=>{i=Math.max(0,Math.min(n,i));amt(i);R.scrollLeft=i*W};
R.addEventListener('scroll',()=>amt(Math.round(R.scrollLeft/W)));
R.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-4,PageUp:4,Home:-99,End:99}[e.key];if(d){e.preventDefault();go(pos+d)}});
// a mouse can drag it too
let sx=null,sl=0,moved=false;
R.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;sx=e.clientX;sl=R.scrollLeft;moved=false});
addEventListener('pointermove',e=>{if(sx===null)return;if(Math.abs(e.clientX-sx)>3){moved=true;R.style.scrollSnapType='none'}if(moved)R.scrollLeft=sl+sx-e.clientX});
addEventListener('pointerup',()=>{if(sx===null)return;sx=null;if(moved){R.style.scrollSnapType='';go(Math.round(R.scrollLeft/W))}});
R.addEventListener('click',e=>{if(moved){moved=false;return}const r=R.getBoundingClientRect();go(pos+Math.round((e.clientX-r.left-r.width/2)/W))});
go(3);
