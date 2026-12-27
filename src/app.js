/* Browser controller. No upload, fetch, storage, eval or remote dependencies. */
(function(){
"use strict";
const W=window.WooMove, D=window.WooMoveDemo, $=id=>document.getElementById(id);
const state={source:null,target:null,names:{source:"",target:""},mapping:Object.create(null),plan:null,tab:"decisions",page:0,selected:null,demoMode:false,generation:{source:0,target:0}};
const PAGE=35;
const txt=(id,v)=>{$(id).textContent=String(v);};
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;}
function notice(message,error=false){const n=$("notice");n.hidden=!message;n.textContent=message;n.className="notice"+(error?" error":"");}
function options(){return {mapping:state.mapping,updateFields:[["Name","fieldName"],["Regular price","fieldPrice"],["Stock","fieldStock"]].filter(([,id])=>$(id).checked).map(([f])=>f)};}
function recalc(reset=true){
 if(reset){state.page=0;$("ack").checked=false;}
 try{state.plan=state.source&&state.target?W.analyze(state.source,state.target,options()):null;}
 catch(e){state.plan=null;notice(e instanceof W.InputError?e.message:"Could not analyze the snapshots.",true);}
 render();
}
function setDoc(side,doc,name){state[side]=doc;state.names[side]=name;state.mapping=Object.create(null);state.generation[side]++;recalc();}
async function loadFile(side,file){
 if(state.demoMode){
  // Never combine a merchant export with an unseen fictional snapshot.
  state.generation.source++;state.generation.target++;
  state.source=null;state.target=null;state.names={source:"",target:""};state.mapping=Object.create(null);state.demoMode=false;
 }
 const gen=++state.generation[side];state[side]=null;state.names[side]="";state.mapping=Object.create(null);recalc();
 if(!file)return;
 try{
  if(file.size>W.LIMITS.bytes)throw new W.InputError("CSV exceeds 5 MiB.");
  const raw=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
  if(gen!==state.generation[side])return;
  const doc=W.parseCSV(raw);
  state[side]=doc;state.names[side]=file.name;notice("Loaded "+side+" product snapshot. "+(!state.source||!state.target?"Select the other real snapshot to compare. ":"")+"Data has stayed in this browser.");recalc();
 }catch(e){if(gen!==state.generation[side])return;notice(side+" file rejected: "+(e instanceof W.InputError?e.message:"Could not read a UTF-8 product CSV."),true);recalc();}
}
function demo(bad){
 if(!state.demoMode&&(state.source||state.target)&&!window.confirm("Replace the current local snapshots with fictional demo files? Unsaved edits will be lost."))return;
 state.demoMode=true;
 state.generation.source++;state.generation.target++;
 state.source=W.parseCSV(bad?D.badSource:D.source);state.target=W.parseCSV(D.target);
 state.names={source:bad?"Demo source · broken parent":"Demo source · seven records",target:"Demo target · five records"};
 state.mapping=Object.create(null);state.tab=bad?"issues":"decisions";$("search").value="";$("filter").value="all";$("fieldName").checked=true;$("fieldPrice").checked=true;$("fieldStock").checked=false;
 notice(bad?"Synthetic broken import loaded. Edit source row 4 and change Parent to BAG-100 to resolve it.":"Fictional demo loaded. A source ID collides with a target-only product, but exact SKU matching keeps the target record safe.");
 recalc();
}
function render(){
 for(const side of ["source","target"]){const doc=state[side];txt(side+"Title",doc?state.names[side]:side==="source"?"Source catalog":"Target catalog");txt(side+"Meta",doc?doc.records.length+" records · "+doc.headers.length+" columns · UTF-8 product CSV":side==="source"?"Choose a WooCommerce product CSV.":"Use a complete, recent target export.");$("clear"+(side==="source"?"Source":"Target")).disabled=!doc;}
 const p=state.plan,c=p?.counts;
 for(const [name,val] of Object.entries({countSource:c?.source,countCreate:c?.create,countUpdate:c?.update,countKeep:c?c.keep+c.targetOnly:undefined,countBlock:c?.block}))txt(name,val??"—");
 txt("reviewCount",c?"Review findings: "+c.review:"Review findings —");txt("issueCount",p?.issues.length??0);
 const pill=$("statusPill");pill.className="pill "+(!p?"idle":p.ready?"ready":"block");pill.textContent=!p?"Waiting for files":p.ready?"Ready for review":"Blocked";
 ["reviewCsv","issuesCsv","planJson"].forEach(id=>$(id).disabled=!p);
 $("ack").disabled=!(p?.ready);if($("ack").disabled)$("ack").checked=false;
 renderTable();renderExports();
}
function setTab(tab){state.tab=tab;state.page=0;$("filter").value="all";renderTable();}
function renderTable(){
 const p=state.plan,zone=$("tableZone"),q=$("search").value.trim().toLowerCase(),filter=$("filter").value;
 for(const [name,id] of [["decisions","tabDecisions"],["issues","tabIssues"],["retained","tabRetained"]]){$(id).classList.toggle("active",state.tab===name);$(id).setAttribute("aria-pressed",String(state.tab===name));}
 $("filter").hidden=state.tab!=="decisions";zone.replaceChildren();
 if(!p){zone.append(element("p","empty","Load both product CSVs to see your migration. The synthetic demo is available above."));txt("pageInfo","No records");$("prev").disabled=$("next").disabled=true;return;}
 let rows, headers;
 if(state.tab==="decisions"){rows=p.decisions.filter(d=>(filter==="all"||filter===d.action)&&[d.sku,d.name,d.targetSku,d.type,d.action].some(x=>x.toLowerCase().includes(q)));headers=["Row","Source product","Decision","Target identity / parent","Field changes","Review"];}
 else if(state.tab==="issues"){rows=p.issues.filter(i=>[i.code,i.sku,i.side,i.message,i.severity].some(x=>String(x).toLowerCase().includes(q)));headers=["Severity","Code / location","SKU","Explanation","Review"];}
 else {rows=p.targetOnly.filter(t=>[t.sku,t.name,t.type,t.id].some(x=>String(x).toLowerCase().includes(q)));headers=["Target SKU","Name","Type","Target ID","Decision"];}
 state.page=Math.min(state.page,Math.max(0,Math.ceil(rows.length/PAGE)-1));
 const start=state.page*PAGE,display=rows.slice(start,start+PAGE);
 if(!display.length)zone.append(element("p","empty","No records match this view."));
 else {
  const table=element("table"),head=element("thead"),hr=element("tr");headers.forEach(h=>hr.append(element("th","",h)));head.append(hr);table.append(head);const tbody=element("tbody");
  const append=(tr,v,cls)=>{const td=element("td",cls);if(v instanceof Node)td.append(v);else td.textContent=String(v??"");tr.append(td);return td;};
  const detail=(primary,sub)=>{const d=element("div");d.append(element("span","cell-primary",primary),element("span","cell-sub",sub));return d;};
  const badge=(x,cls)=>element("span","pill "+cls,x);
  const editButton=row=>{const b=element("button","review-btn","Edit / map");b.type="button";b.addEventListener("click",()=>openEditor(row));return b;};
  for(const item of display){const tr=element("tr");
   if(state.tab==="decisions"){append(tr,item.row);append(tr,detail(item.sku||"(missing SKU)",item.name+" · "+item.type));append(tr,badge(item.action,item.action));
    append(tr,detail(item.targetSku?item.targetSku+" · ID "+item.targetId:item.action==="create"?"New identity":"—",item.parent?"Parent: "+item.parent:"Source ID: "+(item.sourceId||"none")+" (not reused)"));
    const d=element("div","change-text");if(item.changes.length){for(const ch of item.changes.slice(0,4)){d.append(element("div","change-label",ch.field+" · "+ch.action),element("div","cell-sub",(ch.before||"∅")+" → "+(ch.after||"∅")));}}else d.textContent=item.action==="create"?"Draft candidate":"—";append(tr,d);append(tr,editButton(item.row));
   }else if(state.tab==="issues"){append(tr,badge(item.severity,item.severity));append(tr,detail(item.code,item.side+(item.line?" · line "+item.line:"")));append(tr,item.sku||"—");append(tr,item.message,"change-text");append(tr,item.side==="source"&&item.row?editButton(item.row):"Re-export target");
   }else{append(tr,detail(item.sku,"Retained"));append(tr,item.name);append(tr,item.type);append(tr,item.id);append(tr,badge("retain","keep"));}
   tbody.append(tr);
  }table.append(tbody);zone.append(table);
 }
 txt("pageInfo",rows.length?String(start+1)+"–"+String(start+display.length)+" of "+rows.length+" records":"No records");
 $("prev").disabled=state.page===0;$("next").disabled=start+PAGE>=rows.length;
}
function download(name,content,type){
 const url=URL.createObjectURL(new Blob([content],{type})),a=element("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function renderExports(){
 const p=state.plan,node=$("stageFiles"),status=$("exportState");node.replaceChildren();
 if(!p){status.className="export-state";status.textContent="Load two snapshots to prepare outputs.";return;}
 if(!p.ready){status.className="export-state block";status.textContent=p.counts.block+" blocking finding(s). Resolve these before staging CSVs can be downloaded.";return;}
 status.className="export-state ready";status.textContent="No supported blocking findings. Review all "+p.counts.review+" warning(s), verify snapshots and test on staging.";
 if(!$("ack").checked)return;
 try{const files=W.stagingFiles(p,true);if(!files.length){node.append(element("p","tiny","No supported selected changes to export."));return;}
 for(const f of files){const b=element("button","btn primary full","↓ "+f.name+" ("+f.rowCount+")");b.type="button";b.addEventListener("click",()=>download(f.name,f.contents,"text/csv;charset=utf-8"));node.append(b);}
 }catch(e){status.className="export-state block";status.textContent="Cannot prepare staging candidates.";}
}
function openEditor(row){
 const r=state.source?.records.find(x=>x.row===row);if(!r)return;
 state.selected=row;txt("editTitle","Review row "+row);const decision=state.plan.decisions.find(d=>d.row===row);txt("editMeta","Original source line "+r.line+" · Type "+String(r.data.Type||"")+(decision?.targetId?" · Target "+decision.targetSku+" (ID "+decision.targetId+")":" · New or unresolved target"));
 const fields={editSku:"SKU",editName:"Name",editParent:"Parent",editRegular:"Regular price",editSale:"Sale price",editStock:"Stock"};
 for(const [id,key] of Object.entries(fields))$(id).value=r.data[key]||"";
 $("editMapping").value=state.mapping[row]||"";
 const list=$("targetSkus");list.replaceChildren();for(const t of state.target?.records.slice(0,5000)||[]){const opt=element("option");opt.value=t.data.SKU||"";list.append(opt);}
 const issues=$("editIssues");issues.replaceChildren();for(const i of state.plan.issues.filter(i=>i.side==="source"&&i.row===row))issues.append(element("div","",i.code+": "+i.message));txt("editError","");$("editor").showModal();
}
function apply(e){
 e.preventDefault();if(state.selected===null)return;
 try{
  let doc=state.source;const old=doc.records.find(r=>r.row===state.selected),fields={editSku:"SKU",editName:"Name",editParent:"Parent",editRegular:"Regular price",editSale:"Sale price",editStock:"Stock"};
  for(const [id,key] of Object.entries(fields))if(($(id).value)!==(old.data[key]||""))doc=W.editCell(doc,state.selected,key,$(id).value);
  const mapping=$("editMapping").value.trim();if(mapping)state.mapping[state.selected]=mapping;else delete state.mapping[state.selected];
  state.source=doc;$("editor").close();notice("Source row edited in memory. Original CSV has not changed.");recalc();
 }catch(e){txt("editError",e instanceof W.InputError?e.message:"Could not apply the source edit.");}
}
for(const side of ["source","target"]){$(side+"File").addEventListener("change",e=>{const file=e.target.files?.[0];e.target.value="";if(file)loadFile(side,file);});$("clear"+(side==="source"?"Source":"Target")).addEventListener("click",()=>{state.generation[side]++;state[side]=null;state.names[side]="";$(side+"File").value="";state.mapping=Object.create(null);notice(side+" snapshot cleared.");recalc();});}
document.querySelectorAll(".file-btn").forEach(l=>l.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$(l.htmlFor).click();}}));
$("demoBtn").addEventListener("click",()=>demo(false));$("badDemoBtn").addEventListener("click",()=>demo(true));
$("tabDecisions").addEventListener("click",()=>setTab("decisions"));$("tabIssues").addEventListener("click",()=>setTab("issues"));$("tabRetained").addEventListener("click",()=>setTab("retained"));
$("search").addEventListener("input",()=>{state.page=0;renderTable();});$("filter").addEventListener("change",()=>{state.page=0;renderTable();});
$("prev").addEventListener("click",()=>{state.page=Math.max(0,state.page-1);renderTable();});$("next").addEventListener("click",()=>{state.page++;renderTable();});
["fieldName","fieldPrice","fieldStock"].forEach(id=>$(id).addEventListener("change",()=>recalc()));
$("ack").addEventListener("change",renderExports);
$("reviewCsv").addEventListener("click",()=>state.plan&&download("woomove-decisions-review.csv",W.exportReview(state.plan),"text/csv;charset=utf-8"));
$("issuesCsv").addEventListener("click",()=>state.plan&&download("woomove-findings-review.csv",W.exportIssues(state.plan),"text/csv;charset=utf-8"));
$("planJson").addEventListener("click",()=>state.plan&&download("woomove-review-plan.json",W.exportPlan(state.plan),"application/json"));
$("editForm").addEventListener("submit",apply);$("closeEdit").addEventListener("click",()=>$("editor").close());$("cancelEdit").addEventListener("click",()=>$("editor").close());
demo(false);
})();
