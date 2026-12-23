import { useEffect, useMemo, useState, type FormEvent } from 'react';

const STAGES = ['Saved', 'Applied', 'Assessment', 'Interview', 'Offer', 'Rejected', 'Withdrawn'] as const;
type Stage = typeof STAGES[number];
const STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
type Entry = { company: string; job_title: string; city: string; state: string; status: Stage; applied_date: string | null; job_url: string; notes: string };
type Application = Entry & { id: number; updated_at: string };
type Summary = { total: number; active: number; by_status: Record<Stage, number>; by_state: {state: string; count: number}[] };
type History = {id: number; old_status: Stage | null; new_status: Stage; changed_at: string};
const blank: Entry = {company: '', job_title: '', city: '', state: 'NJ', status: 'Saved', applied_date: null, job_url: '', notes: ''};
const colors: Record<Stage, string> = {Saved:'#64748b',Applied:'#366bc7',Assessment:'#a16c20',Interview:'#764cb1',Offer:'#18846b',Rejected:'#b64a53',Withdrawn:'#8d8c92'};

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const r = await fetch(url, options);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Please check the provided fields and try again.');
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}

function App() {
  const [items,setItems] = useState<Application[]>([]);
  const [summary,setSummary] = useState<Summary|null>(null);
  const [search,setSearch] = useState('');
  const [status,setStatus] = useState<Stage|''>('');
  const [state,setState] = useState('');
  const [sort,setSort] = useState<'recent'|'company'|'date'>('recent');
  const [refresh,setRefresh] = useState(0);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [form,setForm] = useState<Entry|null>(null);
  const [editing,setEditing] = useState<number|null>(null);
  const [saving,setSaving] = useState(false);
  const [formError,setFormError] = useState('');
  const [timeline,setTimeline] = useState<{item:Application; entries:History[]}|null>(null);
  const [deleting,setDeleting] = useState<number|null>(null);
  const [notice,setNotice] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams();
    if(search.trim()) params.set('search',search.trim());
    if(status) params.set('status',status);
    if(state) params.set('state',state);
    setLoading(true);
    const timer = window.setTimeout(() => {
      Promise.all([request<Application[]>('/api/applications?'+params,{signal:abort.signal}),
                   request<Summary>('/api/summary',{signal:abort.signal})]).then(([a,b]) => {
        setItems(a); setSummary(b); setError('');
      }).catch((e:Error) => {if(e.name !== 'AbortError') setError(e.message)})
        .finally(()=>{if(!abort.signal.aborted)setLoading(false)});
    }, 150);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [search,status,state,refresh]);
  const sorted = useMemo(() => {
    const copy = [...items];
    if(sort==='company')copy.sort((a,b)=>a.company.localeCompare(b.company));
    if(sort==='date')copy.sort((a,b)=>(b.applied_date||'').localeCompare(a.applied_date||''));
    return copy;
  }, [items,sort]);
  const [page,setPage] = useState(1);
  const pageSize = 12;
  useEffect(()=>setPage(1),[search,status,state,sort,refresh]);
  const pages = Math.max(1, Math.ceil(sorted.length/pageSize));
  const shown = sorted.slice((page-1)*pageSize,page*pageSize);

  function openForm(item?: Application) {
    setEditing(item?.id ?? null);setForm(item ? {...item} : {...blank});setFormError(''); setNotice('');
  }
  async function submit(e:FormEvent) {
    e.preventDefault(); if(!form)return;
    setSaving(true);setFormError('');
    try {
      await request<Application>(editing===null?'/api/applications':'/api/applications/'+editing,{
        method:editing===null?'POST':'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)
      });
      setNotice(editing===null?'Application added.':'Application updated.');
      setForm(null);setRefresh(n=>n+1);
    } catch(e) {setFormError((e as Error).message)} finally {setSaving(false)}
  }
  async function changeStatus(item:Application,next:Stage) {
    try {
      await request('/api/applications/'+item.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...item,status:next})});
      setNotice('Application status updated.');setRefresh(n=>n+1);
    } catch(e) {setError((e as Error).message)}
  }
  async function viewHistory(item:Application) {
    try {const entries=await request<History[]>('/api/applications/'+item.id+'/history');setTimeline({item,entries})}
    catch(e) {setError((e as Error).message)}
  }
  async function remove(id:number) {
    try {await request('/api/applications/'+id,{method:'DELETE'});setDeleting(null);setNotice('Application removed.');setRefresh(n=>n+1)}
    catch(e){setError((e as Error).message);setDeleting(null)}
  }
  const update = <K extends keyof Entry>(key:K,value:Entry[K])=>setForm(prev=>prev?{...prev,[key]:value}:prev);
  return (
    <div className="shell">
      <header className="top"><div className="brand"><div className="mark">OT</div><div><strong>Opportunity Tracker</strong><span>Personal application workspace</span></div></div><a className="button secondary" href="/api/export">Export CSV</a></header>
      <main>
        <div className="intro"><div><h1>Applications</h1><p>Track opportunities and see where you stand.</p></div><button className="button primary" onClick={()=>openForm()}>+ Add application</button></div>
        {error && <div className="alert" role="alert">{error} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></div>}
        {notice && <div className="notice" role="status">{notice}<button aria-label="Dismiss notice" onClick={()=>setNotice('')}>×</button></div>}
        <div className="metrics">
          {[['Total opportunities',summary?.total],['Active applications',summary?.active],['Interviews',summary?.by_status.Interview],['Offers',summary?.by_status.Offer]].map(([label,n])=><div className="metric" key={label}><span>{label}</span><strong>{n??'—'}</strong></div>)}
        </div>
        <div className="insights">
          <section className="panel"><h2>Application pipeline</h2><div className="stage-chart">
            {STAGES.map(s=><button className="stage-row" key={s} onClick={()=>setStatus(status===s?'':s)} aria-pressed={status===s}><span>{s}</span><span className="bar-track"><span className="bar" style={{width:((summary?.by_status[s]??0)/Math.max(summary?.total??0,1)*100)+'%',background:colors[s]}}/></span><strong>{summary?.by_status[s]??0}</strong></button>)}
          </div></section>
          <section className="panel"><h2>Top states</h2><div className="states">
            {summary?.by_state.slice(0,6).map(s=><button className="state-row" key={s.state} onClick={()=>setState(state===s.state?'':s.state)} aria-pressed={state===s.state}><span className="state-code">{s.state}</span><span className="bar-track"><span className="bar" style={{width:(s.count/Math.max(summary.total,1)*100)+'%'}}/></span><strong>{s.count}</strong></button>)}
            {summary?.by_state.length===0&&<p>No applications yet.</p>}
          </div></section>
        </div>
        <section className="panel table-panel">
          <div className="table-head"><div><h2>All opportunities</h2><span className="sub">{sorted.length} matching records</span></div><button className="text-button" onClick={()=>{setSearch('');setStatus('');setState('');setSort('recent')}}>Clear filters</button></div>
          <div className="filters">
            <label className="search"><span>Search</span><input placeholder="Company, role or city" value={search} onChange={e=>setSearch(e.target.value)}/></label>
            <label><span>Status</span><select value={status} onChange={e=>setStatus(e.target.value as Stage|'')}><option value="">All statuses</option>{STAGES.map(s=><option key={s}>{s}</option>)}</select></label>
            <label><span>State</span><select value={state} onChange={e=>setState(e.target.value)}><option value="">All states</option>{STATES.map(s=><option key={s}>{s}</option>)}</select></label>
            <label><span>Sort by</span><select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="recent">Last updated</option><option value="company">Company</option><option value="date">Application date</option></select></label>
          </div>
          <div className="table-scroll"><table><thead><tr><th>Company / role</th><th>Location</th><th>Status</th><th>Applied</th><th>Actions</th></tr></thead><tbody>
            {shown.map(a=><tr key={a.id}><td><strong>{a.company}</strong><div className="sub">{a.job_title}</div>{a.job_url&&<a href={a.job_url} target="_blank" rel="noreferrer">Job posting ↗</a>}</td><td>{a.city?a.city+', ':''}{a.state}</td><td><select aria-label={'Status for '+a.company+' '+a.job_title} className="stage-select" style={{color:colors[a.status]}} value={a.status} onChange={e=>changeStatus(a,e.target.value as Stage)}>{STAGES.map(s=><option key={s}>{s}</option>)}</select></td><td>{a.applied_date||'—'}</td><td className="actions"><button onClick={()=>openForm(a)}>Edit</button><button onClick={()=>viewHistory(a)}>History</button><button className="delete" onClick={()=>setDeleting(a.id)}>Delete</button></td></tr>)}
            {shown.length===0&&<tr><td colSpan={5} className="empty">{loading?'Loading applications…':'No matching opportunities. Add an application or change your filters.'}</td></tr>}
          </tbody></table></div>
          <div className="pagination"><span>{sorted.length?((page-1)*pageSize+1)+'–'+Math.min(page*pageSize,sorted.length):'0'} of {sorted.length}</span><button disabled={page===1} onClick={()=>setPage(n=>n-1)}>Previous</button><span>{page} / {pages}</span><button disabled={page>=pages} onClick={()=>setPage(n=>n+1)}>Next</button></div>
        </section>
      </main>
      {form&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setForm(null)}}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="form-title"><div className="dialog-head"><h2 id="form-title">{editing===null?'Add application':'Edit application'}</h2><button onClick={()=>setForm(null)} aria-label="Close" disabled={saving}>×</button></div>
        <form onSubmit={submit}>
          {formError&&<div role="alert" className="alert">{formError}</div>}
          <label>Company<input required autoFocus value={form.company} maxLength={120} onChange={e=>update('company',e.target.value)}/></label>
          <label>Job title<input required value={form.job_title} maxLength={160} onChange={e=>update('job_title',e.target.value)}/></label>
          <div className="form-grid"><label>City<input value={form.city} onChange={e=>update('city',e.target.value)}/></label><label>State<select value={form.state} onChange={e=>update('state',e.target.value)}>{STATES.map(s=><option key={s}>{s}</option>)}</select></label></div>
          <div className="form-grid"><label>Status<select value={form.status} onChange={e=>update('status',e.target.value as Stage)}>{STAGES.map(s=><option key={s}>{s}</option>)}</select></label><label>Applied date<input type="date" value={form.applied_date||''} onChange={e=>update('applied_date',e.target.value||null)}/></label></div>
          <label>Job URL<input type="url" value={form.job_url} placeholder="https://..." onChange={e=>update('job_url',e.target.value)}/></label>
          <label>Notes<textarea rows={3} value={form.notes} maxLength={3000} onChange={e=>update('notes',e.target.value)}/></label>
          <div className="form-actions"><button type="button" className="button secondary" onClick={()=>setForm(null)} disabled={saving}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving?'Saving…':'Save application'}</button></div>
        </form></section></div>}
      {timeline&&<div className="overlay"><section className="dialog" role="dialog" aria-modal="true"><div className="dialog-head"><h2>Status history</h2><button onClick={()=>setTimeline(null)} aria-label="Close">×</button></div><p className="sub">{timeline.item.company} · {timeline.item.job_title}</p><ol className="history">{timeline.entries.map(h=><li key={h.id}><strong>{h.old_status?h.old_status+' → ':''}{h.new_status}</strong><span>{h.changed_at} UTC</span></li>)}</ol><button className="button secondary" onClick={()=>setTimeline(null)}>Close</button></section></div>}
      {deleting!==null&&<div className="overlay"><section className="dialog small" role="dialog" aria-modal="true"><h2>Delete this application?</h2><p>This also removes its status history. This action cannot be undone.</p><div className="form-actions"><button className="button secondary" onClick={()=>setDeleting(null)}>Cancel</button><button className="button danger" onClick={()=>remove(deleting)}>Delete</button></div></section></div>}
    </div>
  );
}
export default App;
