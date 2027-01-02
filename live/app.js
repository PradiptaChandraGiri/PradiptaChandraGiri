'use strict';
const user = 'PradiptaChandraGiri';
const $ = id => document.getElementById(id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const link = (r, title) => {
  const a = node('a', title);
  a.href = 'https://github.com/' + user + '/' + encodeURIComponent(r.name);
  return a;
};
const date = value => new Date(value).toLocaleDateString(undefined, {year:'numeric', month:'short', day:'numeric'});
const timestamp = value => new Date(value).toLocaleString();
let projects = [], selected, expanded = false, checked, loading = false;
const metric = () => $('metric').value;
const count = r => r.pushes == null ? 'Unavailable' : r.pushes + (r.stale ? ' *' : '');
function detail(r) {
  selected = r.name;
  for (const b of $('bars').children) b.setAttribute('aria-pressed', b.dataset.name === selected);
  const dl = node('dl');
  for (const [k,v] of Object.entries({'Pushes':count(r),'Stars':r.stargazers_count,'Forks':r.forks_count,
    'Last push':date(r.pushed_at),'Created':date(r.created_at)})) dl.append(node('dt',k),node('dd',v));
  $('info').replaceChildren(node('div',r.language || 'Repository','tag'),node('h2',r.name),
    node('p',r.description || ''),dl,link(r,'View repository ↗'));
}
function draw() {
  const key = metric();
  const sorted = [...projects].sort((a,b)=>(b[key] ?? -1)-(a[key] ?? -1) || b.pushed_at.localeCompare(a.pushed_at));
  const rows = expanded ? sorted : sorted.slice(0,5);
  $('bars').replaceChildren();
  for (const r of rows) {
    const button = node('button',null,'bar');
    button.dataset.name = r.name;
    const row = node('div',null,'row');
    row.append(node('span',r.name),node('b',key === 'pushes' ? count(r) : r[key]));
    const track = node('div',null,'track'), fill = node('div');
    fill.style.width = (r[key] || 0)*100/(sorted[0][key] || 1)+'%';
    track.append(fill);
    button.append(row,track);
    button.onclick = () => {
      detail(r);
      if (matchMedia('(max-width:720px)').matches) {
        $('info').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
    };
    $('bars').append(button);
  }
  $('more').hidden = sorted.length <= 5;
  $('more').textContent = expanded ? 'Show top five' : 'Show all '+projects.length;
  if (rows.length) detail(rows.find(r=>r.name===selected) || rows[0]);
  else $('info').textContent = 'No eligible projects.';
}
function directory() {
  const q = $('filter').value.trim().toLowerCase(), key = $('sort').value;
  const matches = projects.filter(r=>(r.name+' '+(r.language||'')).toLowerCase().includes(q))
    .sort((a,b)=>b[key].localeCompare(a[key]));
  $('list').replaceChildren();
  for (const r of matches) {
    const row = node('div',null,'repo');
    row.append(link(r,r.name+' ↗'),node('small',(key==='created_at'?'Created ':'Pushed ')+date(r[key])),
      node('small',[r.language,count(r)+' pushes',r.stargazers_count+' stars',r.forks_count+' forks'].filter(Boolean).join('  ·  ')));
    $('list').append(row);
  }
  if (!matches.length) $('list').textContent = 'No matching projects.';
}
function render() {
  const sum = k => projects.reduce((n,r)=>n+r[k],0);
  const stats = {'Projects':projects.length,'Recorded pushes':projects.some(r=>r.pushes==null)?'—':sum('pushes')+(projects.some(r=>r.stale)?' *':''),'Stars':sum('stargazers_count'),'Forks':sum('forks_count')};
  $('stats').replaceChildren();
  for (const [k,v] of Object.entries(stats)) {
    const card = node('div');
    card.append(node('small',k),node('b',v));
    $('stats').append(card);
  }
  draw();
  directory();
}
async function json(url) {
  const res = await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw new Error('HTTP '+res.status);
  return res.json();
}
async function pages(path) {
  const all = [];
  for (let page=1;;page++) {
    const rows = await json('https://api.github.com/'+path+'?per_page=100&page='+page);
    all.push(...rows);
    if (rows.length<100) return all;
  }
}
async function refresh() {
  if (loading) return;
  loading = true;
  $('refresh').disabled = true;
  $('status').textContent = 'Checking public repositories…';
  try {
    if (!checked) {
      for (const url of ['https://raw.githubusercontent.com/'+user+'/'+user+'/main/dashboard/activity.json','../dashboard/activity.json']) {
        try {
          const snapshot = await json(url);
          projects = snapshot.projects.map(r=>({...r,stale:true}));
          checked = snapshot.asOf;
          render();
          $('status').textContent = 'Snapshot · '+timestamp(checked)+' · Checking GitHub…';
          break;
        } catch {}
      }
    }
    const repos = await pages('users/'+user+'/repos');
    const eligible = repos.filter(r=>!r.private && !r.archived && !r.disabled && !r.fork && r.size && r.name.toLowerCase()!==user.toLowerCase());
    const previous = new Map(projects.map(r=>[r.name,r]));
    const queue = [...eligible];
    async function worker() {
      while (queue.length) {
        const r = queue.shift(), old = previous.get(r.name);
        if (old?.verified && old.pushed_at===r.pushed_at && old.id===r.id && Date.now()-old.verified<1800000) {
          r.pushes = old.pushes;
          r.verified = old.verified;
          continue;
        }
        try {
          const events = await pages('repos/'+user+'/'+encodeURIComponent(r.name)+'/activity');
          r.pushes = events.filter(e=>['push','force_push'].includes(e.activity_type)).length;
          r.verified = Date.now();
        } catch {
          r.pushes = old?.pushes;
          r.stale = true;
        }
      }
    }
    $('status').textContent = 'Checking activity for '+eligible.length+' projects…';
    await Promise.all([worker(),worker()]);
    projects = eligible;
    checked = Date.now();
    $('status').textContent = 'GitHub checked · '+timestamp(checked)+(projects.some(r=>r.stale)?' · * Some push counts are cached or unavailable.':'');
    render();
  } catch {
    $('status').textContent = 'GitHub unavailable. '+(checked?'Showing saved data from '+timestamp(checked):'Try refreshing later.');
  } finally {
    loading = false;
    $('refresh').disabled = false;
  }
}
$('refresh').onclick = refresh;
$('filter').oninput = directory;
$('sort').onchange = directory;
$('metric').onchange = () => {selected=null;draw();};
$('more').onclick = () => {expanded=!expanded;draw();};
setInterval(()=>{if (!document.hidden) refresh();},300000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden && Date.now()-new Date(checked||0)>300000) refresh();});
if (location.hash==='#recent') $('sort').value='pushed_at';
refresh();
