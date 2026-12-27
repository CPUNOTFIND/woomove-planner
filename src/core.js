/* WooMove Planner — offline and non-destructive. MIT. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.WooMove=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const LIMITS=Object.freeze({bytes:5*1024*1024,rows:10000,cols:120,cell:65536,attributes:10});
const TYPES=new Set(["simple","variable","variation"]);
const HEADERS=["ID","Type","SKU","Name","Parent","Regular price","Sale price","Stock"];
const FIELDS=["Name","Regular price","Sale price","Stock"];
class InputError extends Error{}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const text=v=>String(v??"");
const norm=v=>text(v).trim();
const key=v=>norm(v).normalize("NFC").toLocaleLowerCase("en-US");
const lookalike=v=>norm(v).normalize("NFKC").toLocaleLowerCase("en-US");
const formula=v=>/^[\t\r\n]|^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text(v));
const idValid=v=>/^[1-9]\d{0,18}$/.test(v);
const asMoney=v=>{if(!/^\d{1,12}(?:\.\d{1,6})?$/.test(v))return null;const [a,b=""]=v.split(".");return BigInt(a)*1000000n+BigInt(b.padEnd(6,"0"));};
const safeText=v=>!formula(v)&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(v);
const csvQuote=v=>{v=text(v);return /[",\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;};
const reviewCell=v=>formula(v)?"text:"+text(v):text(v);
const identityText=v=>text(v)===""?"":"text:"+text(v);
const csv=(headers,rows,review=false)=>[headers,...rows].map(r=>r.map(v=>csvQuote(review?reviewCell(v):v)).join(",")).join("\r\n")+"\r\n";

function parseCSV(raw) {
 if(typeof raw!=="string")throw new InputError("Expected a UTF-8 CSV text file.");
 if(new TextEncoder().encode(raw).length>LIMITS.bytes)throw new InputError("CSV exceeds 5 MiB.");
 raw=raw.replace(/^\uFEFF/,"");
 if(raw.includes("\0"))throw new InputError("CSV contains binary NUL bytes.");
 let rows=[],row=[],field="",state=0,line=1,start=1;
 const pushField=()=>{if(field.length>LIMITS.cell)throw new InputError("A CSV cell exceeds the size limit.");row.push(field);field="";if(row.length>LIMITS.cols)throw new InputError("Too many CSV columns.");};
 const pushRow=()=>{pushField();if(row.some(v=>v!==""))rows.push({line:start,values:row});row=[];if(rows.length>LIMITS.rows+1)throw new InputError("More than 10,000 CSV records.");};
 for(let i=0;i<raw.length;i++){
   const ch=raw[i];
   if(state===1){if(ch==='"'){if(raw[i+1]==='"'){field+='"';i++;}else state=2;}else{field+=ch;if(ch==="\n"||(ch==="\r"&&raw[i+1]!=="\n"))line++;}continue;}
   if(state===2 && ch!==","&&ch!=="\r"&&ch!=="\n")throw new InputError("Unexpected character after quoted CSV cell at line "+line+".");
   if(ch===","){pushField();state=0;continue;}
   if(ch==="\r"||ch==="\n"){if(ch==="\r"&&raw[i+1]==="\n")i++;pushRow();line++;start=line;state=0;continue;}
   if(ch==='"'){if(field!==""||state===2)throw new InputError("Unexpected quote at line "+line+".");state=1;continue;}
   field+=ch;
 }
 if(state===1)throw new InputError("Unclosed quoted CSV cell.");
 if(field!==""||row.length||state===2)pushRow();
 if(!rows.length)throw new InputError("Empty CSV file.");
 const names=rows.shift().values.map(v=>v.trim()),seen=new Set();
 if(names.some(v=>!v))throw new InputError("Empty CSV column header.");
 for(const name of names){const n=key(name);if(seen.has(n))throw new InputError("Duplicate CSV column header.");seen.add(n);
   if(/(^|[\s_:.-])(billing|customer|order|email|phone)([\s_:.-]|$)|shipping[\s_-]*(address|phone|name|email)|^(first|last)[\s_-]+name$/i.test(n)||/^(billing|customer|orderid|ordernumber|emailaddress|phonenumber|shippingaddress|shippingphone|shippingname|shippingemail|firstname|lastname)/i.test(n.replace(/[^a-z0-9]/g,"")))throw new InputError("This appears to contain customer/order/contact fields. Only product CSVs are supported.");
 }
 for(const required of ["Type","SKU","Name"]){if(!seen.has(key(required)))throw new InputError("Missing required product column: "+required+". Export using WooCommerce Products > Export.");}
 const canonical=new Map(HEADERS.map(v=>[key(v),v]));
 for(let i=1;i<=LIMITS.attributes;i++)for(const suffix of ["name","value(s)","visible","global"])canonical.set(key("Attribute "+i+" "+suffix),"Attribute "+i+" "+suffix);
 const headers=names.map(v=>canonical.get(key(v))||v);
 const records=rows.map((r,i)=>{if(r.values.length!==headers.length)throw new InputError("Column count differs at line "+r.line+".");const data=Object.create(null);headers.forEach((h,j)=>data[h]=r.values[j]);return {row:i+2,line:r.line,data};});
 return {headers,records};
}
function cloneCatalog(doc){return {headers:[...doc.headers],records:doc.records.map(r=>({row:r.row,line:r.line,data:Object.assign(Object.create(null),r.data)}))};}
function editCell(doc,row,field,value){
 if(!["SKU","Parent","Name","Regular price","Sale price","Stock"].includes(field))throw new InputError("Unsupported editable field.");
 if(typeof value!=="string"||value.length>LIMITS.cell)throw new InputError("Invalid cell value.");
 const next=cloneCatalog(doc), r=next.records.find(x=>x.row===row);
 if(!r)throw new InputError("Source row not found.");
 if(!next.headers.includes(field)){next.headers.push(field);for(const item of next.records)item.data[field]="";}
 r.data[field]=value;return next;
}
function splitValues(v){
 const out=[];let part="";
 for(let i=0;i<v.length;i++){
  if(v[i]==="\\"){if(i+1>=v.length||![",","\\"].includes(v[i+1]))return null;part+=v[++i];}
  else if(v[i]===","){out.push(part.trim());part="";}
  else part+=v[i];
 }
 out.push(part.trim());
 if(out.some(x=>!x)||new Set(out.map(lookalike)).size!==out.length)return null;
 return out;
}
function attrs(data){
 const map=new Map(),raw=[];
 for(let i=1;i<=LIMITS.attributes;i++){
  const n=norm(data["Attribute "+i+" name"]),v=norm(data["Attribute "+i+" value(s)"]);
  if(!n&&!v)continue;
  const visible=norm(data["Attribute "+i+" visible"]),global=norm(data["Attribute "+i+" global"]);
  const values=splitValues(v);
  if(!n||!values||map.has(key(n))||!safeText(text(data["Attribute "+i+" name"]))||!safeText(text(data["Attribute "+i+" value(s)"]))||values.some(x=>!safeText(x))||![ "", "0","1"].includes(visible)||!["","0","1"].includes(global))return null;
  const a={name:n,values,rawValue:v,visible,global};
  map.set(key(n),a);raw.push(a);
 }
 return {map,raw};
}
function signature(row){
 if(!row.attr)return null;
 return JSON.stringify([...row.attr.map.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,[...x.values].sort()]));
}
function attrCompatible(parent,child,subset=false){
 if(!parent.attr||!child.attr||!parent.attr.map.size||parent.attr.map.size!==child.attr.map.size)return false;
 for(const [n,a] of child.attr.map){const p=parent.attr.map.get(n);if(!p||p.name!==a.name||(!subset&&a.values.length!==1)||a.values.some(v=>!p.values.includes(v)))return false;
   // A different global/local attribute identity can change variation matching.
   if(p.global!==a.global&&p.global!==""&&a.global!=="")return false;
 }
 return true;
}
const issue=(severity,code,side,row,message)=>({severity,code,side,row:row?.row??null,line:row?.line??null,sku:row?.sku??"",message});
function build(doc,side,issues){
 const rows=[],bySku=new Map(),byId=new Map(),byFold=new Map();
 function add(row,code,msg,severity="block"){issues.push(issue(severity,code,side,row,msg));if(severity==="block")row.invalid=true;}
 for(const rec of doc.records){
  const d=rec.data,r={row:rec.row,line:rec.line,d,sku:norm(d.SKU),id:norm(d.ID),type:key(d.Type),name:norm(d.Name),parentRef:norm(d.Parent),invalid:false,target:null,parent:null};
  r.attr=attrs(d);rows.push(r);
  if(!r.sku||r.sku!==text(d.SKU)||r.sku.length>200||!safeText(r.sku)||/[\r\n\t]/.test(r.sku)||/^id:/i.test(r.sku))add(r,"sku_invalid","A nonblank exact SKU without surrounding space or formula-like text is required.");
  if(r.sku){const f=lookalike(r.sku);if(!byFold.has(f))byFold.set(f,[]);byFold.get(f).push(r);if(!bySku.has(r.sku))bySku.set(r.sku,r);}
  if(r.id){if(!idValid(r.id))add(r,"id_invalid","ID must be a positive decimal product ID.");else{if(byId.has(r.id)){add(r,"duplicate_id","Product ID is repeated in this snapshot.");add(byId.get(r.id),"duplicate_id","Product ID is repeated in this snapshot.");}else byId.set(r.id,r);}}
  else if(side==="target")add(r,"target_id_missing","Target records require their exported product ID; re-export the target.");
  if(!TYPES.has(r.type))add(r,"unsupported_type","Only simple, variable and variation products are covered.",side==="source"?"block":"review");
  if(side==="source"){
    if(!r.name||r.name.length>500||!safeText(text(d.Name)))add(r,"name_invalid","Source product name is blank, too long, or formula/control-like.");
    for(const field of ["Regular price","Sale price"]){const v=norm(d[field]);if(v&&asMoney(v)===null)add(r,"price_invalid",field+" must use a plain nonnegative decimal (up to 6 decimal places).");}
    const regular=asMoney(norm(d["Regular price"])),sale=asMoney(norm(d["Sale price"]));
    if(sale!==null&&(regular===null||sale>regular))add(r,"sale_invalid","A nonblank sale price must not exceed its regular price.");
    const stock=norm(d.Stock);if(stock&&!/^\d{1,9}$/.test(stock))add(r,"stock_invalid","Only nonnegative whole stock quantities (up to 9 digits) are supported.");
  }
  if(!r.attr)add(r,"attribute_invalid","Attribute names, values or flags are ambiguous or unsupported.",side==="source"?"block":"review");
  if(r.attr&&(r.type==="variable"||r.type==="variation")&&r.attr.raw.some(a=>a.global===""))add(r,"attribute_identity_unknown","Variable/variation attribute global flags must explicitly be 0 or 1; re-export the catalog.");
  if(doc.headers.some(h=>/^attribute \d+ (name|value\(s\)|visible|global)$/i.test(h)&&Number(h.split(" ")[1])>LIMITS.attributes&&norm(d[h])))add(r,"attribute_limit","More than 10 nonempty attribute groups are not supported.");
  if(r.type!=="variation"&&r.parentRef)add(r,"parent_unexpected","A base product must not have a Parent.");
 }
 for(const same of byFold.values())if(same.length>1)for(const r of same)add(r,"duplicate_sku","SKU is duplicated or differs only by case/Unicode normalization in this snapshot.");
 const index={rows,bySku,byId,byFold};
 for(const r of rows)if(r.type==="variation"){
   r.parent=resolveParent(index,r.parentRef);
   if(!r.parent||r.parent===r||r.parent.type!=="variable"){add(r,"parent_unresolved","Variation Parent must resolve to one variable product in this snapshot.");continue;}
   if(!attrCompatible(r.parent,r)){add(r,"variation_attributes","Variation attributes must identify one exact value for every parent attribute.");}
 }
 const combos=new Map();
 for(const r of rows)if(r.type==="variation"&&r.parent&&r.attr){const sig=signature(r),token=JSON.stringify([r.parent.sku,sig]);if(combos.has(token)){add(r,"duplicate_combination","Two variations under one parent use the same attribute combination.");add(combos.get(token),"duplicate_combination","Two variations under one parent use the same attribute combination.");}else combos.set(token,r);}
 index.combos=combos;return index;
}
function resolveParent(index,ref){
 if(!ref)return null;
 if(ref.startsWith("id:"))return idValid(ref.slice(3))?index.byId.get(ref.slice(3))||null:null;
 return index.bySku.get(ref)||null;
}
function analyze(source,target,options={}){
 const issues=[],s=build(source,"source",issues),t=build(target,"target",issues);
 if(!s.rows.length)issues.push(issue("block","source_empty","source",null,"Source catalog has no records."));
 const map=options.mapping||Object.create(null),used=new Map(),decisions=[];
 const add=(r,code,msg,severity="block")=>{issues.push(issue(severity,code,"source",r,msg));if(severity==="block")r.invalid=true;};
 for(const rawRow of Object.keys(map)){if(!s.rows.some(r=>String(r.row)===rawRow))issues.push(issue("block","mapping_row","source",null,"A mapping references a missing source row."));}
 // Identity matching is exact SKU or an explicitly selected target SKU. A
 // source product ID NEVER becomes a target ID.
 for(const r of s.rows){
  let existing=t.bySku.get(r.sku)||null,override=own(map,String(r.row))?norm(map[r.row]):"";
  if(override){
    const explicit=t.bySku.get(override);
    if(!explicit){add(r,"mapping_missing","Manual target SKU does not exist in the target snapshot.");}
    else if(existing&&existing!==explicit){add(r,"mapping_conflict","An exact SKU already exists; mapping to a different product is unsafe.");}
    else {existing=explicit;if(r.sku!==existing.sku)add(r,"mapping_manual","Manual match preserves the target SKU; source SKU will not be written.","review");}
  }else if(!existing&&(t.byFold.get(lookalike(r.sku))||[]).length){add(r,"case_match","Only a case/Unicode-equivalent target SKU exists. Choose its exact SKU explicitly or fix the source.");}
  r.target=existing;
  if(existing){
    if(existing.invalid)add(r,"target_invalid","Matched target record has unresolved validation errors.");
    if(!TYPES.has(existing.type)||existing.type!==r.type)add(r,"type_change","Product type changes are outside the safe plan.");
    if(used.has(existing.row)){add(r,"target_reused","Two source rows map to the same target record.");add(used.get(existing.row),"target_reused","Two source rows map to the same target record.");}
    else used.set(existing.row,r);
  }
  if(r.id&&t.byId.has(r.id)&&t.byId.get(r.id)!==existing)add(r,"source_id_collision","Source ID belongs to a different target product; source ID will be discarded.","review");
 }
 // Parent relationship validation happens only after every candidate identity is known.
 for(const r of s.rows){
   if(r.type==="variable"){
      if(!r.attr||!r.attr.map.size)add(r,"parent_attributes","Variable parent needs at least one complete attribute group.");
      if(r.target&&!attrCompatible(r.target,r,true))add(r,"attribute_change","Existing variable product attributes are incompatible; parent option changes are not automated.");
   }
   if(r.type==="variation"&&r.parent){
     if(r.parent.invalid)add(r,"parent_blocked","Source parent has a blocking issue.");
     const targetParent=r.parent.target;
     if(r.target&&(!targetParent||r.target.parent!==targetParent))add(r,"reparent","Existing variation belongs to a different target parent. Reparenting is not automated.");
     if(targetParent&&!attrCompatible(targetParent,r))add(r,"target_parent_attributes","Source variation attributes do not match its target parent's options.");
     if(r.target&&signature(r)!==signature(r.target))add(r,"variation_change","Existing variation option identity differs. Attribute changes are not automated.");
     if(targetParent&&r.attr){
        const other=t.combos.get(JSON.stringify([targetParent.sku,signature(r)]));
        if(other&&other!==r.target)add(r,"target_combo","Target parent already has this attribute combination under another SKU. Review before creating a duplicate.");
     }
   }
 }
 // Propagate invalid parent after all checks even if source rows were unordered.
 for(const r of s.rows)if(r.type==="variation"&&r.parent?.invalid&&!r.invalid)add(r,"parent_blocked","Source parent has a blocking issue.");
 const allowed=new Set(options.updateFields||["Name","Regular price"]);
 for(const field of allowed)if(!["Name","Regular price","Stock"].includes(field))issues.push(issue("block","update_field","source",null,"Unsupported update field."));
 for(const r of s.rows){
   const matched=r.target,changes=[],update=[];
   if(matched){
    for(const field of FIELDS){
      const before=norm(matched.d[field]),after=norm(r.d[field]);
      const same=(field.endsWith("price")&&before&&after&&asMoney(before)!==null&&asMoney(after)!==null)?asMoney(before)===asMoney(after):before===after;
      if(same)continue;
      let selected=allowed.has(field)&&after!==""&&(field!=="Name"||r.type!=="variation")&&(field!=="Regular price"||r.type!=="variable");
      if(field==="Stock"&&r.type==="variable")selected=false;
      if(selected&&field==="Regular price"&&(!target.headers.includes("Regular price")||!target.headers.includes("Sale price"))){
        selected=false;add(r,"price_snapshot_incomplete","Target export must include regular AND sale prices before preparing price updates.");
      }
      if(selected&&field==="Stock"&&!target.headers.includes("Stock")){
        selected=false;add(r,"stock_snapshot_incomplete","Target export must include Stock before preparing stock updates.");
      }
      if(selected&&field==="Regular price"){
        const targetSale=norm(matched.d["Sale price"]);
        if(targetSale&&(asMoney(targetSale)===null||asMoney(after)===null||asMoney(targetSale)>asMoney(after))){selected=false;add(r,"price_sale_conflict","Existing target sale price could exceed the proposed regular price. Resolve in the target before updating.");}
      }
      changes.push({field,before,after,action:selected?"update":after===""?"keep (blank source)":"review only"});
      if(selected)update.push({field,value:after});
    }
   }
   if(!matched&&(r.type==="simple"||r.type==="variation")&&!norm(r.d["Regular price"]))add(r,"new_unpriced","New draft has no regular price; review before using it.","review");
   const parent=r.parent?(r.parent.target?"id:"+r.parent.target.id:r.parent.sku):"";
   decisions.push({row:r.row,line:r.line,sku:r.sku,sourceId:r.id,type:r.type,name:r.name,targetSku:matched?.sku||"",targetId:matched?.id||"",parent,action:r.invalid?"blocked":matched?(update.length?"update":"keep"):"create",changes,update,data:r.d,attributes:r.attr?.raw||[]});
 }
 const targetOnly=t.rows.filter(r=>!used.has(r.row)).map(r=>({sku:r.sku,id:r.id,type:r.type,name:r.name}));
 const counts={source:s.rows.length,target:t.rows.length,create:0,update:0,keep:0,blocked:0,targetOnly:targetOnly.length,review:issues.filter(i=>i.severity==="review").length,block:issues.filter(i=>i.severity==="block").length};
 for(const d of decisions)counts[d.action]++;
 return {version:"0.1",counts,issues,decisions,targetOnly,ready:counts.block===0};
}
function exportReview(plan){
 const codes=new Map();
 for(const i of plan.issues.filter(i=>i.side==="source"&&i.row!==null)){if(!codes.has(i.row))codes.set(i.row,[]);codes.get(i.row).push(i.code);}
 const rows=plan.decisions.map(d=>[d.row,identityText(d.sku),identityText(d.sourceId),d.type,d.action,identityText(d.targetSku),identityText(d.targetId),identityText(d.parent),d.changes.map(c=>c.field+": "+c.action).join("; "),(codes.get(d.row)||[]).join("; ")]);
 for(const t of plan.targetOnly)rows.push(["","", "",t.type,"target-only (retain)",identityText(t.sku),identityText(t.id),"","",""]);
 return csv(["Source row","Source SKU","Source ID","Type","Decision","Target SKU","Target ID","Proposed Parent","Field changes","Issue codes"],rows,true);
}
function exportIssues(plan){return csv(["Severity","Code","Snapshot","CSV row","Line","SKU","Explanation"],plan.issues.map(i=>[i.severity,i.code,i.side,i.row,i.line,identityText(i.sku),i.message]),true);}
function exportPlan(plan){
 return JSON.stringify({schema:"woomove.review.v1",counts:plan.counts,ready:plan.ready,issues:plan.issues,
 decisions:plan.decisions.map(({data,attributes,...d})=>d),targetOnly:plan.targetOnly},null,2);
}
function stagingFiles(plan,acknowledged=false){
 if(!plan.ready)throw new InputError("Blocking issues must be resolved before candidate export.");
 if(!acknowledged)throw new InputError("Explicitly review the plan and confirm a staging-only workflow.");
 const out=[],creates=plan.decisions.filter(d=>d.action==="create"),maxAttr=Math.max(0,...creates.map(d=>d.attributes.length));
 const headers=["Type","SKU","Name","Published","Parent","Regular price","Sale price"];
 for(let i=1;i<=maxAttr;i++)headers.push("Attribute "+i+" name","Attribute "+i+" value(s)","Attribute "+i+" visible","Attribute "+i+" global");
 const makeRows=rows=>rows.map(d=>{
   const a=[d.type,d.sku,d.name,"-1",d.parent,d.type==="variable"?"":norm(d.data["Regular price"]),d.type==="variable"?"":norm(d.data["Sale price"])];
   for(let i=0;i<maxAttr;i++){const at=d.attributes[i];a.push(...(at?[at.name,at.rawValue,at.visible,at.global]:["","","",""]));}return a;
 });
 const parents=creates.filter(d=>d.type!=="variation"),variants=creates.filter(d=>d.type==="variation");
 if(parents.length)out.push({name:"01-create-products-DRAFT.csv",mode:"create",step:1,rowCount:parents.length,contents:csv(headers,makeRows(parents))});
 if(variants.length)out.push({name:"02-create-variations-DRAFT.csv",mode:"create",step:2,rowCount:variants.length,contents:csv(headers,makeRows(variants))});
 for(const [i,field] of ["Name","Regular price","Stock"].entries()){
  const rows=plan.decisions.flatMap(d=>d.update.filter(u=>u.field===field).map(u=>[d.targetId,d.targetSku,u.value]));
  if(rows.length)out.push({name:"0"+(i+3)+"-update-"+field.toLowerCase().replaceAll(" ","-")+".csv",mode:"update",step:i+3,rowCount:rows.length,contents:csv(["ID","SKU",field],rows)});
 }
 return out;
}
return Object.freeze({LIMITS,InputError,parseCSV,cloneCatalog,editCell,analyze,exportReview,exportIssues,exportPlan,stagingFiles});
});
