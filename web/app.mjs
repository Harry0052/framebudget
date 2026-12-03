import {select, summarize} from './sampler.mjs';
const q = s => document.querySelector(s);
const make = (tag,text) => Object.assign(document.createElement(tag), {textContent:text});
const controls = ['#clip','#policy','#hz'].map(q);
function draw(data,picks) {
  const end=data.frames.at(-1)[0] || 1;
  const cx=t=>20+760*t/end;
  const cy=v=>122-105*v;
  q('#line').setAttribute('d',data.frames.map(([t,v],i)=>(i?'L':'M')+cx(t)+','+cy(v)).join(' '));
  q('#picks').replaceChildren(...picks.map(index=>{
    const [t,v]=data.frames[index];
    const node=document.createElementNS('http://www.w3.org/2000/svg','circle');
    node.setAttribute('cx',cx(t)); node.setAttribute('cy',cy(v)); node.setAttribute('r','3.1');
    node.setAttribute('fill',v>=data.threshold?'#ad371f':'#385894'); return node;
  }));
}
try {
  const res=await fetch('./frames.json',{signal:AbortSignal.timeout(10000)});
  if(!res.ok) throw new Error('Missing measurements');
  const data=await res.json();
  function render() {
    const [clip,policy,hz]=controls.map(el=>el.value);
    const d=data[clip];
    controls[2].disabled=policy==='full';
    const picks=select(d.frames, policy, Number(hz), d.motion);
    const m=summarize(d,picks);
    const source='./'+d.clip;
    if (q('video').getAttribute('src')!==source) q('video').setAttribute('src',source);
    const prov=q('#provenance');
    if(clip==='open') {
      const link=make('a','Red flowers by Editor');
      link.href='https://commons.wikimedia.org/wiki/File:Red_flowers.webm';
      const license=make('a','CC BY 3.0'); license.href='https://creativecommons.org/licenses/by/3.0/';
      prov.replaceChildren(link,' · ',license,'. Trimmed, resized and muted. No event labels; recall is not measured.');
    } else {
      prov.textContent='MIT-licensed controlled proxy. Event times are authored ground truth for this clip, not a real incident.';
    }
    q('#metrics').replaceChildren(...[
      ['Decoded frames',m.decoded],['Detector calls',m.calls],
      ['Recall',m.total ? m.hits+' / '+m.total : 'Not measured'],
      ['False alarms',m.alarms ?? 'Not measured'],['Positive bursts',m.positiveBursts],
    ].flatMap(([k,v])=>[make('dt',k),make('dd',v)]));
    q('#events').replaceChildren(...m.outcomes.map(row=>make('li',row.id+': '+(row.hit?'Hit, delay '+row.delay+' ms':'Missed'))));
    draw(d,picks);
  }
  controls.forEach(el=>el.addEventListener('change',render));
  render();
} catch {
  q('#metrics').replaceChildren(make('dt','Status'),make('dd','Unable to load the measured frame data.'));
}
