import {useState,useEffect} from 'react'
import {Dialog,Failure,useAction} from '../../registers/components/Controls'
import {recoveryAction} from '../api'
export function useNavigationWarning(enabled){
 useEffect(()=>{
 if(!enabled)return
 function warn(event){event.preventDefault();event.returnValue=true}
 window.addEventListener('beforeunload',warn)
 return ()=>window.removeEventListener('beforeunload',warn)
 },[enabled])
}
export default function Enable({csrf,close,done}){
 const {busy,run,error}=useAction()
 const [code,setCode]=useState('')
 const [saved,setSaved]=useState(false)
 useNavigationWarning(busy||Boolean(code))
 return <Dialog title={code?'Save your recovery code':'Enable backups'} busy={busy||Boolean(code)} close={close}>
 <div className="emp-body">
 {code?<><p>Save this code offline, separately from your backups. It will not be shown here again. Anyone with the code and archive can access the data.</p>
 <code className="backup-code" data-testid="recovery-code">{code}</code>
 <label className="emp-check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/>I saved the recovery code offline</label></>:<>
 <p>This creates a recovery code and saves a local key on this Mac. You will need the original code to restore your office.</p>
 <p>Have a safe offline location ready. After saving the code, create your first backup.</p></>}
 <Failure message={error}/></div>
 <footer className="emp-actions">
 {code?<button className="emp-primary" disabled={!saved} onClick={()=>done('Backups enabled. Create your first backup.')}>Done</button>:<>
 <button disabled={busy} className="emp-secondary" onClick={close}>Cancel</button>
 <button disabled={busy} className="emp-primary" onClick={()=>run(async()=>setCode((await recoveryAction(csrf,'enable')).code))}>Enable and show code</button></>}
 </footer></Dialog>
}
