import {compareRules,presetConfigs,createComparisonExample} from '/src/comparison.mjs';

const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Independent, reusable rule-comparison panel. Does not mutate source frames or active rules. */
export function mountLab({container,getFrames=()=>[],getConfig=()=>({}),onApply=()=>{}}={}) {
  if(typeof container==='string')container=document.querySelector(container);
  if(!(container instanceof Element))throw new TypeError('A lab container element is required.');
  container.classList.add('rule-lab');
  container.innerHTML=`<div class="lab-heading"><div><h2>Compare before you change.</h2><p>Run three rule presets against the same detections and inspect which events each one creates.</p></div><span class="badge neutral">Rule comparison lab</span></div><div class="lab-disclosure"><strong>Rule comparison, not detector accuracy.</strong><span>Incident counts describe rule behavior on these frames. A lower count does not establish a safer or more accurate configuration.</span></div><div class="lab-controls"><label>Comparison input<select data-lab="source"><option value="current">Current metadata, if available</option><option value="example">Synthetic example</option></select></label><button class="button primary" data-lab="analyze">Analyze scenario</button><button class="button secondary" data-lab="export" disabled>Export comparison JSON</button></div><div class="lab-feedback" data-lab="feedback" role="status">Analyze a scenario to compare event counts and the first event timestamp.</div><div data-lab="results" hidden></div><div class="lab-method"><strong>Controlled comparison</strong><span>Same frames · same polygon · same cooldown · independent engine per preset. First event offset is measured from the first metadata timestamp; it is not end-to-end processing latency.</span></div>`;
  const find=key=>container.querySelector(`[data-lab="${key}"]`);
  let report=null,inputKind='synthetic',activeFrames=[];
  function feedback(message,error=false){find('feedback').textContent=message;find('feedback').classList.toggle('error',error);}
  async function analyze(){
    const button=find('analyze');button.disabled=true;feedback('Evaluating the same sequence under each preset…');
    try {
      const supplied=find('source').value==='example'?[]:await getFrames();
      activeFrames=Array.isArray(supplied)&&supplied.length?supplied:createComparisonExample();
      inputKind=Array.isArray(supplied)&&supplied.length?'supplied':'synthetic';
      const baseline=await getConfig();
      report={...compareRules(activeFrames,presetConfigs(baseline)),inputKind,sourceLabel:inputKind==='synthetic'?'Synthetic example':'Supplied session metadata · unverified',exportedAt:new Date().toISOString()};
      const maximum=Math.max(...report.results.map(r=>r.incidentCount),1);
      find('results').hidden=false;
      find('results').innerHTML=`<div class="lab-result-context"><span class="badge ${inputKind==='synthetic'?'warning':'neutral'}">${escape(report.sourceLabel)}</span><span>${report.frameCount} frames · ${report.sourceCount} source${report.sourceCount===1?'':'s'} · ${((report.lastTimestamp-report.firstTimestamp)/1000).toFixed(1)} s metadata span</span></div><div class="lab-table-scroll"><table class="lab-table"><thead><tr><th>Rule preset</th><th>Confidence / dwell</th><th>Incidents</th><th>First event offset</th><th>Use this preset</th></tr></thead><tbody>${report.results.map((r,index)=>`<tr><td><strong>${escape(r.name)}</strong><span class="lab-count-track" aria-hidden="true"><span style="width:${r.incidentCount/maximum*100}%"></span></span></td><td>${Math.round(r.config.confidence*100)}% / ${(r.config.dwellMs/1000).toFixed(1)} s</td><td><strong>${r.incidentCount}</strong><span class="lab-cell-note">${r.alertedTracks} distinct tracks</span></td><td>${r.firstAlertOffsetMs===null?'No alert':`${(r.firstAlertOffsetMs/1000).toFixed(1)} s`}</td><td><button class="button secondary" data-lab-preset="${index}">Apply ${escape(r.name)}</button></td></tr>`).join('')}</tbody></table></div><details class="lab-events"><summary>Inspect the exact event decisions</summary>${report.results.map(r=>`<div><h3>${escape(r.name)} · ${r.incidentCount} events</h3><p>${r.events.length?r.events.map(e=>`${escape(e.trackId)} at +${(e.offsetMs/1000).toFixed(1)} s (${Math.round(e.confidence*100)}%, ${(e.dwellMs/1000).toFixed(1)} s dwell)`).join('<br>'):'No qualifying events for this configuration.'}</p></div>`).join('')}</details>`;
      find('export').disabled=false;
      feedback(`${inputKind==='synthetic'?'Synthetic example used. No session frames were supplied.':'Supplied metadata evaluated; source remains unverified.'} Results use your current polygon and cooldown.`);
    }catch(error){report=null;find('results').hidden=true;find('export').disabled=true;feedback(error.message,true);}finally{button.disabled=false;}
  }
  find('analyze').onclick=analyze;
  find('export').onclick=()=>{
    if(!report)return;
    const payload={...report,exportedAt:new Date().toISOString(),limitations:['Rule behavior only; no detector accuracy measured','No GPU FPS or physical safety validation','Supplied metadata and source provenance are not independently verified']};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='sentinel-rule-comparison.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);feedback('Comparison JSON exported with input provenance and limitations.');
  };
  container.addEventListener('click',async event=>{
    const button=event.target.closest('[data-lab-preset]');if(!button||!report)return;
    const selected=report.results[Number(button.dataset.labPreset)];if(!selected)return;
    button.disabled=true;
    try{await onApply({confidence:selected.config.confidence,dwellMs:selected.config.dwellMs});feedback(`${selected.name} applied: ${Math.round(selected.config.confidence*100)}% confidence and ${(selected.config.dwellMs/1000).toFixed(1)} s dwell. Existing polygon and cooldown preserved.`);}catch(error){feedback(`Preset was not applied: ${error.message}`,true);}finally{button.disabled=false;}
  });
  return {analyze,getReport:()=>report,destroy:()=>{container.replaceChildren();container.classList.remove('rule-lab');}};
}
