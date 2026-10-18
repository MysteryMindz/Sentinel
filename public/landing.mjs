const menu=document.querySelector('#menu-toggle'),nav=document.querySelector('#site-nav');
function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open navigation');}
menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';nav.classList.toggle('open',open);menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');});
nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){closeMenu();menu.focus();}});
document.addEventListener('click',e=>{if(!e.target.closest('.site-header'))closeMenu();});
const stage=document.querySelector('.signal-stage'),marker=document.querySelector('#track-marker'),label=document.querySelector('#sequence-state'),progress=document.querySelector('#sequence-progress'),toggle=document.querySelector('#motion-toggle'),icon=document.querySelector('#motion-icon'),buttons=[...document.querySelectorAll('[data-stage]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const states=['Person enters the zone','Dwell threshold reached','Incident ready for review'];
let elapsed=0,last=0,frame=0,visible=true,playing=!reduced.matches;
function render(){
  const t=(elapsed%12000)/12000,phase=t<.36?0:t<.7?1:2,travel=Math.min(t/.42,1),eased=1-Math.pow(1-travel,2);
  marker.setAttribute('transform',`translate(${(120+280*eased).toFixed(1)} ${(292-132*eased*eased).toFixed(1)})`);
  stage.dataset.phase=String(phase);label.textContent=states[phase];progress.style.width=`${(t*100).toFixed(2)}%`;
  document.querySelector('#sequence-symbol').textContent=phase===2?'✓':'↗';buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===phase)));
}
function reflectPlayback(){toggle.setAttribute('aria-pressed',String(playing));toggle.setAttribute('aria-label',playing?'Pause animation':'Play animation');icon.setAttribute('d',playing?'M9 6v12M15 6v12':'m8 5 11 7-11 7Z');}
function tick(now){frame=0;if(!playing||!visible||document.hidden){last=0;return;}if(last)elapsed+=Math.min(now-last,100);last=now;render();frame=requestAnimationFrame(tick);}
function schedule(){cancelAnimationFrame(frame);frame=0;last=0;if(playing&&visible&&!document.hidden)frame=requestAnimationFrame(tick);}
toggle.addEventListener('click',()=>{playing=!playing;reflectPlayback();schedule();});
buttons.forEach(b=>b.addEventListener('click',()=>{playing=false;elapsed=[1200,5400,9600][Number(b.dataset.stage)];reflectPlayback();render();schedule();}));
reduced.addEventListener('change',()=>{if(reduced.matches){playing=false;reflectPlayback();schedule();}});
document.addEventListener('visibilitychange',schedule);
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;schedule();},{threshold:.05}).observe(stage);
reflectPlayback();render();schedule();
