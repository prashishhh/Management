import {labels,dateTime,describe} from '../model/backup'
export default function Status({backup,open,busy}){
 const [title,note]=describe(backup.status)
 const setup=backup.status==='not_configured'
 return <section className="admin-panel backup-status">
 <div className="emp-toolbar">
 <div><h2>{title}</h2><p>{note}</p></div>
 {setup?<button disabled={busy} className="emp-primary" onClick={()=>open('enable')}>Enable backups</button>:
 <button className="emp-primary" disabled={busy||backup.status==='metadata_error'} onClick={()=>open('create')}>Create and verify backup</button>}
 </div>
 {backup.failure?.at&&<p role="alert">Last failure · {dateTime(backup.failure.at)} · {backup.failure.reason||backup.failure.error}</p>}
 <div className="backup-destinations">{Object.entries(backup.destinations||{}).map(([key,online])=>{
 const copy=backup.copies?.[key]
 const local=key==='local'
 const last=local?backup.last_verified:copy?.last_copy
 return <article key={key}><div className="emp-toolbar"><strong>{labels[key]||key}</strong>
 <span className={'emp-status '+(online&&!copy?.error?'active':'')}>{copy?.error?'Copy failed':online?'Available':setup&&local?'Pending setup':'Unavailable'}</span></div>
 <p>{last?(local?'Last verified':'Last copied'):'No '+(local?'verification':'copy')+' recorded'}</p>
 {last&&<strong>{dateTime(last)}</strong>}
 {copy?.error&&<p className="backup-reason" role="alert">{copy.reason||'The last copy failed. Create a backup to see the reason.'}{copy.failed_at?' ('+dateTime(copy.failed_at)+')':''}</p>}</article>
 })}</div>
 <details><summary>Backup schedule and storage</summary>
 <p>The installed Mac backup agent runs at login and hourly while logged in. A development server alone does not schedule backups. Manual snapshots stay pinned.</p>
 <p>Only configured locations are shown. Copy status reflects the local destination folder. Check iCloud sync and external media independently. Keep the recovery code separate from backups.</p>
 </details></section>
}
