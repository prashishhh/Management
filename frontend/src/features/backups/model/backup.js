export const labels={local:'This Mac',icloud:'iCloud Drive',ssd:'External SSD'}
const states={
 not_configured:['Backups not enabled','Enable backups and store the recovery code offline before creating the first snapshot.'],
 pending:['First backup needed','Create a verified backup now.'],
 verified:['Local backup verified','The most recent local backup passed verification when it was created.'],
 degraded:['Check additional copies','The local backup passed verification. Check the configured destinations below.'],
 missing:['Local backup missing','The last verified archive is unavailable. Check your storage and create a new backup.'],
 overdue:['Backup overdue','The last verified backup is over 25 hours old. Check the backup schedule and available storage.'],
 failed:['Backup failed','Check available space and folder permissions before trying again.'],
 metadata_error:['Status unavailable','Check the backup metadata and storage permissions. You can still review independent archives.'],
}
export function describe(state){
 return Object.hasOwn(states,state)?states[state]:['Status unknown','Refresh to check backup status.']
}
const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kathmandu',dateStyle:'medium',timeStyle:'medium'})
export const dateTime=value=>value&&Number.isFinite(Date.parse(value))?time.format(new Date(value))+' NPT':'Unknown time'
const kinds={manual:'Manual',hourly:'Hourly',daily:'Daily',preupdate:'Before update'}
export function archiveInfo(row){
 const match=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z-([a-z]+)-/.exec(row.name)
 if(!match)return {kind:'Archive',time:'Unknown time'}
 const [,year,month,day,hour,minute,second,type]=match
 return {kind:kinds[type]||type,time:dateTime(year+'-'+month+'-'+day+'T'+hour+':'+minute+':'+second+'Z')}
}
export function matches(row,search){
 const info=archiveInfo(row)
 const text=[row.name,row.source,labels[row.source],info.kind,info.time].join(' ').toLowerCase()
 return search.trim().toLowerCase().split(/\s+/).every(word=>text.includes(word))
}
export function size(bytes){
 if(bytes<1024)return bytes+' B'
 const index=Math.min(3,Math.floor(Math.log(bytes)/Math.log(1024)))
 return (bytes/1024**index).toFixed(1)+' '+['B','KiB','MiB','GiB'][index]
}
export function selection(point,file,code){
 if(!code?.trim())throw Error('Enter the original recovery code.')
 if(point?.name&&point?.source)return {code:code.trim(),source:point.source,name:point.name}
 if(!file?.size||!file.name.toLowerCase().endsWith('.wcb'))throw Error('Choose a nonempty .wcb archive.')
 return {code:code.trim(),archive:file}
}
export function restoreFields(verified,confirm){
 if(!verified?.manifest?.fingerprint||!verified.selection)throw Error('Verify the selected archive first.')
 if(confirm!=='RESTORE')throw Error('Type RESTORE to confirm.')
 return {...verified.selection,confirm,fingerprint:verified.manifest.fingerprint}
}
const tables={
 accounts_user:'User accounts',
 employees_employee:'Employees',
 employees_leave:'Leave records',
 payroll_payrollentry:'Payroll entries',
 expenses_expense:'Expenses',
 expenses_expensecategory:'Expense categories',
 income_income:'Income',
 income_incomecategory:'Income categories',
 letters_letter:'Letters',
 letters_referencesequence:'Letter sequences',
 documents_document:'Documents',
 audit_event:'Audit events',
}
const rank=table=>{const index=Object.keys(tables).indexOf(table);return index<0?99:index}
export function previewRows(counts={}){
 return Object.entries(counts).map(([table,count])=>({table,label:tables[table]||table.replaceAll('_',' '),count:Number(count)}))
  .sort((a,b)=>rank(a.table)-rank(b.table))
}
export function settingRows(settings={}){
 return Object.entries(settings).map(([key,value])=>[key.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()),String(value)])
}
export function kindLabel(kind){return kinds[kind]||kind||'Archive'}
export function downloadPath(point){
 return '/api/v1/recovery/download/?'+new URLSearchParams({source:point.source,name:point.name})
}
export function setupToken(hash){
 return new URLSearchParams(String(hash||'').replace(/^#/,'')).get('setup')||''
}
const modes={
 database_missing:['Office database missing','The live database could not be found. Restore a verified backup to bring the office back.'],
 database_unavailable:['Office database damaged','The live database failed its integrity check. Restore a verified backup. The damaged folder is retained.'],
 secret_missing:['Signing secret missing','The office signing secret is missing. Restoring a backup brings back its saved settings.'],
 owner_unavailable:['No active owner','No active owner account was found. Restore a backup that includes an active owner.'],
 interrupted:['Restore interrupted','A previous restoration was interrupted and rolled back. Verify a backup and restore again.'],
 no_owner:['Set up your office','Create the owner account to get started. Moving from another Mac? Restore its backup instead.'],
}
export function describeMode(mode){
 return Object.hasOwn(modes,mode)?modes[mode]:['Office unavailable','The office service reported '+String(mode||'an unknown state').replaceAll('_',' ')+'.']
}
