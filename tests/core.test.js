const test=require("node:test"),assert=require("node:assert/strict");
const W=require("../src/core.js");require("../src/demo.js");const D=globalThis.WooMoveDemo;
const headers=["ID","Type","SKU","Name","Parent","Regular price","Sale price","Stock","Attribute 1 name","Attribute 1 value(s)","Attribute 1 visible","Attribute 1 global"];
function make(rows,h=headers){const esc=x=>/[",\r\n]/.test(String(x??""))?'"'+String(x??"").replaceAll('"','""')+'"':String(x??"");return [h,...rows].map(r=>r.map(esc).join(",")).join("\r\n")+"\r\n";}
const doc=rows=>W.parseCSV(make(rows));
const row=(id,sku,type="simple",parent="",price="10",attrs=["","","",""])=>[id,type,sku,"Name "+sku,parent,price,"","3",...attrs];
const variable=(id,sku,values="Red, Blue")=>row(id,sku,"variable","","",["Color",values,"1","0"]);
const variation=(id,sku,parent,value="Red")=>row(id,sku,"variation",parent,"10",["Color",value,"1","0"]);
const codes=p=>new Set(p.issues.map(i=>i.code));
const analyze=(s,t,opts)=>W.analyze(doc(s),doc(t),opts);
const stage=(s,t,opts)=>W.stagingFiles(analyze(s,t,opts),true);

test("RFC-style CSV supports BOM, quoted commas, CRLF and embedded quotes/newlines",()=>{
 const x=W.parseCSV("\uFEFFID,Type,SKU,Name\r\n1,simple,0007,\"A \"\"quote\"\", and\r\nnext line\"\r\n");
 assert.equal(x.records[0].data.SKU,"0007");assert.equal(x.records[0].data.Name,'A "quote", and\r\nnext line');
 assert.equal(x.records[0].line,2);
});
test("malformed CSV rejects uneven row width, stray/unclosed quotes and extra suffix",()=>{
 for(const raw of ["Type,SKU,Name\nsimple,sku","Type,SKU,Name\nsimple,\"sku","Type,SKU,Name\nsimple,a\"b,c","Type,SKU,Name\nsimple,\"sku\"z,name"]){assert.throws(()=>W.parseCSV(raw),W.InputError);}
});
test("duplicate headers and PII export headers refused before product processing",()=>{
 for(const raw of ["Type,SKU,sku,Name\nsimple,a,b,c","Type,SKU,Name,Billing email\nsimple,a,b,x","Type,SKU,Name,Customer ID\nsimple,a,b,1","Type,SKU,Name,Order Number\nsimple,a,b,1","Type,SKU,Name,Shipping address 1\nsimple,a,b,x"]){assert.throws(()=>W.parseCSV(raw),W.InputError);}
});
test("required fields must be present, empty target with header is valid",()=>{
 assert.throws(()=>W.parseCSV("SKU,Name\nx,y"),W.InputError);
 assert.equal(W.parseCSV("Type,SKU,Name\n").records.length,0);
});
test("record, field and input size caps",()=>{
 assert.throws(()=>W.parseCSV("Type,SKU,Name\nsimple,a,"+"x".repeat(W.LIMITS.cell+1)),W.InputError);
 assert.throws(()=>W.parseCSV("Type,SKU,Name\n"+("simple,a,x\n".repeat(W.LIMITS.rows+1))),W.InputError);
 assert.throws(()=>W.parseCSV("x".repeat(W.LIMITS.bytes+1)),W.InputError);
});
test("prototype-shaped header neither mutates Object.prototype nor identity",()=>{
 const x=W.parseCSV("Type,SKU,Name,__proto__,constructor\nsimple,a,b,c,d");
 assert.equal(x.records[0].data.__proto__,"c");assert.equal(Object.getPrototypeOf(x.records[0].data),null);assert.equal({}.c,undefined);
});
test("real demo has four creations, three updates, two retained target-only, one source-ID warning",()=>{
 const p=W.analyze(W.parseCSV(D.source),W.parseCSV(D.target));
 assert.deepEqual(p.counts,{source:7,target:5,create:4,update:3,keep:0,blocked:0,targetOnly:2,review:1,block:0});
 const d=p.decisions.find(d=>d.sku==="BAG-100");assert.equal(d.sourceId,"101");assert.equal(d.targetId,"500");
 const files=W.stagingFiles(p,true);assert.equal(files.length,4);
 const create=files.find(f=>f.step===1).contents;assert.ok(!create.includes("ID,"));
 assert.match(create,/simple,BOOK-101,Pocket guide,-1/);
 const updates=files.find(f=>f.step===3).contents;assert.match(updates,/500,BAG-100,Harbor canvas bag/);assert.doesNotMatch(updates,/101,BAG-100/);
});
test("source ID collision never matches by database ID",()=>{
 const p=analyze([row("1","SOURCE")],[row("1","TARGET")]);
 assert.equal(p.decisions[0].action,"create");assert.equal(p.targetOnly[0].sku,"TARGET");
 assert.ok(codes(p).has("source_id_collision"));assert.ok(!W.stagingFiles(p,true)[0].contents.includes("ID,"));
});
test("source ID parent converted to verified existing target ID",()=>{
 const p=analyze([variable("10","P"),variation("11","V","id:10")],[variable("90","P")]);
 assert.equal(p.decisions[1].parent,"id:90");
 const f=W.stagingFiles(p,true).find(f=>f.step===2);assert.match(f.contents,/variation,V,Name V,-1,id:90/);
});
test("new parent/variant separated into ordered creation files; no source ID in outputs",()=>{
 const files=stage([variation("11","V","id:10"),variable("10","P")],[]);
 assert.deepEqual(files.map(f=>f.step),[1,2]);assert.match(files[1].contents,/variation,V,Name V,-1,P/);
 assert.doesNotMatch(files[1].contents,/id:10/);
});
test("numeric parent is SKU, never guessed database ID",()=>{
 const p=analyze([variable("10","P"),variation("11","V","10")],[]);
 assert.ok(codes(p).has("parent_unresolved"));assert.equal(p.ready,false);
 const p2=analyze([variable("10","10"),variation("11","V","10")],[]);
 assert.equal(p2.ready,true);
});
test("source and target duplicate/case-colliding SKUs block candidate export",()=>{
 for(const [s,t] of [[[row("1","ABC"),row("2","abc")],[]],[[row("1","A")],[row("3","A"),row("4","A")]]]){
  const p=analyze(s,t);assert.equal(p.ready,false);assert.ok(codes(p).has("duplicate_sku"));assert.throws(()=>W.stagingFiles(p,true),W.InputError);
 }
});
test("case-only existing target requires explicit mapping, preserves exact target SKU",()=>{
 let p=analyze([row("1","mug")],[row("9","MUG")]);assert.ok(codes(p).has("case_match"));assert.equal(p.ready,false);
 p=analyze([row("1","mug")],[row("9","MUG")],{mapping:{2:"MUG"}});assert.equal(p.ready,true);assert.equal(p.decisions[0].targetSku,"MUG");assert.ok(codes(p).has("mapping_manual"));
 assert.match(W.stagingFiles(p,true)[0].contents,/9,MUG,Name mug/);
});
test("two source rows cannot map same target",()=>{
 const p=analyze([row("1","A"),row("2","B")],[row("9","C")],{mapping:{2:"C",3:"C"}});
 assert.ok(codes(p).has("target_reused"));assert.equal(p.ready,false);
});
test("manual target must exist and cannot override exact match",()=>{
 assert.ok(codes(analyze([row("1","A")],[row("9","A")],{mapping:{2:"B"}})).has("mapping_missing"));
 assert.ok(codes(analyze([row("1","A")],[row("9","A"),row("10","B")],{mapping:{2:"B"}})).has("mapping_conflict"));
});
test("target-only records retained, no delete operation emitted",()=>{
 const p=analyze([row("1","A")],[row("9","B"),row("10","C")]);
 assert.equal(p.targetOnly.length,2);assert.match(W.exportReview(p),/target-only \(retain\)/);assert.ok(W.stagingFiles(p,true).every(f=>f.mode==="create"));
});
test("existing type change / reparent forbidden",()=>{
 let p=analyze([variable("1","P")],[row("2","P")]);assert.ok(codes(p).has("type_change"));
 p=analyze([variable("1","P"),variation("2","V","P")],[variable("3","P"),variable("4","Q"),variation("5","V","Q")]);
 assert.ok(codes(p).has("reparent"));assert.equal(p.ready,false);
});
test("target existing same option combo different SKU blocked",()=>{
 const p=analyze([variable("1","P"),variation("2","V","P")],[variable("3","P"),variation("4","ALREADY","P")]);
 assert.ok(codes(p).has("target_combo"));assert.equal(p.ready,false);
});
test("duplicate combinations in source blocked",()=>{
 const p=analyze([variable("1","P"),variation("2","R1","P"),variation("3","R2","P")],[]);
 assert.ok(codes(p).has("duplicate_combination"));
});
test("invalid child option, wildcard and unsupported multiple values blocked",()=>{
 for(const v of ["Green","","Red, Blue"]){const p=analyze([variable("1","P"),variation("2","V","P",v)],[]);assert.equal(p.ready,false);assert.ok(codes(p).has("variation_attributes")||codes(p).has("attribute_invalid"));}
});
test("existing target parent option incompatibility and variant identity changes block",()=>{
 const p=analyze([variable("1","P","Red, Blue"),variation("2","V","P","Red")],[variable("3","P","Blue, Green"),variation("4","V","P","Blue")]);
 assert.ok(codes(p).has("attribute_change"));assert.ok(codes(p).has("variation_change"));assert.equal(p.ready,false);
});
test("unsafe text and invalid numeric amounts block; report neutralizes formula text",()=>{
 let a=row("1","=SUM(1,2)");a[5]="1e6";const p=analyze([a],[]);
 assert.ok(codes(p).has("sku_invalid"));assert.ok(codes(p).has("price_invalid"));
 assert.match(W.exportReview(p),/text:=SUM/);assert.match(W.exportIssues(p),/text:=SUM/);
});
test("source and target blank fields: source blanks never generate clear writes",()=>{
 const s=row("1","SKU");s[5]="";s[7]="";
 const t=row("9","SKU");t[5]="20";t[7]="19";
 const p=analyze([s],[t],{updateFields:["Name","Regular price","Stock"]});
 assert.ok(p.decisions[0].changes.every(c=>c.action==="keep (blank source)"));assert.equal(W.stagingFiles(p,true).length,0);
});
test("money comparison exact and formatted equivalents unchanged",()=>{
 const s=row("1","A");s[5]="00010.0000";
 const p=analyze([s],[row("9","A")]);assert.equal(p.decisions[0].action,"keep");
});
test("sale price constraints and regular update versus existing sale",()=>{
 let s=row("1","A");s[6]="12";assert.ok(codes(analyze([s],[])).has("sale_invalid"));
 s=row("1","A");s[5]="8";const t=row("9","A");t[6]="9";
 const p=analyze([s],[t]);assert.ok(codes(p).has("price_sale_conflict"));assert.equal(p.ready,false);
});
test("stock opt-in only; per-field output cannot introduce blank updates",()=>{
 const s=row("1","A");s[7]="6";const t=row("9","A");
 let p=analyze([s],[t]);assert.equal(p.decisions[0].action,"keep");
 p=analyze([s],[t],{updateFields:["Stock"]});const f=W.stagingFiles(p,true)[0];assert.equal(f.step,5);assert.equal(f.contents,"ID,SKU,Stock\r\n9,A,6\r\n");
});
test("target IDs missing, repeated, unsupported source type are not guessed",()=>{
 assert.ok(codes(analyze([row("1","A")],[row("","A")])).has("target_id_missing"));
 assert.ok(codes(analyze([row("1","A")],[row("9","A"),row("9","B")])).has("duplicate_id"));
 assert.ok(codes(analyze([row("1","A","external")],[])).has("unsupported_type"));
});
test("broken demo edits only in memory, resolves parent, resets blocking state",()=>{
 const original=W.parseCSV(D.badSource),target=W.parseCSV(D.target);
 let p=W.analyze(original,target);assert.equal(p.ready,false);
 assert.throws(()=>W.stagingFiles(p,true),W.InputError);
 const revised=W.editCell(original,4,"Parent","BAG-100");assert.equal(original.records[2].data.Parent,"id:9999");
 p=W.analyze(revised,target);assert.equal(p.ready,true);
 assert.throws(()=>W.stagingFiles(p,false),W.InputError);assert.ok(W.stagingFiles(p,true).length);
});
test("export is review-only JSON and never embeds raw unrelated columns",()=>{
 const h=[...headers,"Meta: private-field"], s=[...row("1","A"),"PRIVATE_CANARY"];
 const p=W.analyze(W.parseCSV(make([s],h)),doc([]));
 assert.doesNotMatch(W.exportPlan(p),/PRIVATE_CANARY/);
 assert.doesNotMatch(W.exportReview(p),/PRIVATE_CANARY/);
 assert.doesNotMatch(W.stagingFiles(p,true)[0].contents,/PRIVATE_CANARY/);
});

test("partial target price/stock export cannot certify scalar update",()=>{
 const src=doc([row("1","A")]),target=W.parseCSV("ID,Type,SKU,Name\\n9,simple,A,Name A\\n".replaceAll("\\n","\n"));
 const p=W.analyze(src,target,{updateFields:["Regular price","Stock"]});
 assert.ok(codes(p).has("price_snapshot_incomplete"));assert.ok(codes(p).has("stock_snapshot_incomplete"));assert.equal(p.ready,false);
});
test("unknown attribute identity or nonempty eleventh dimension blocked",()=>{
 const a=variable("1","P");a[11]="";assert.ok(codes(analyze([a],[])).has("attribute_identity_unknown"));
 const h=[...headers,"Attribute 11 name","Attribute 11 value(s)"],t=[...variable("9","P"),"Size","Small"];
 const p=W.analyze(doc([variable("1","P")]),W.parseCSV(make([t],h)));assert.ok(codes(p).has("attribute_limit"));
});
test("source new unpriced is explicitly review, newline SKU and camel-case contact header refused",()=>{
 const p=analyze([row("1","A","simple","","")],[]);assert.ok(codes(p).has("new_unpriced"));assert.equal(p.ready,true);
 assert.ok(codes(analyze([row("1","X\nY")],[])).has("sku_invalid"));
 assert.throws(()=>W.parseCSV("Type,SKU,Name,CustomerEmail\nsimple,x,y,z\n"),W.InputError);
});

test("fullwidth and leading control formula text blocked; review identities explicit text",()=>{
 for(const bad of ["＝SUM(1,2)","＋1","－2","＠x","\tfoo"]){
  const s=row("1","A");s[3]=bad;const p=analyze([s],[]);assert.ok(codes(p).has("name_invalid"));assert.equal(p.ready,false);
 }
 const s=row("1","0007"),t=row("9","0007");const p=analyze([s],[t]);assert.match(W.exportReview(p),/text:0007/);assert.match(W.exportPlan(p),/"sku": "0007"/);
});
test("compatibility-width SKU lookalikes and case-insensitive attribute values require review",()=>{
 let p=analyze([row("1","ＣＡＦＥ")],[row("9","CAFE")]);assert.ok(codes(p).has("case_match"));assert.equal(p.ready,false);
 p=analyze([row("1","ＣＡＦＥ")],[row("9","CAFE")],{mapping:{2:"CAFE"}});assert.equal(p.ready,true);assert.equal(p.decisions[0].targetSku,"CAFE");
 for(const v of ["Red,red","Red,Ｒｅｄ"]){p=analyze([variable("1","P",v),variation("2","R1","P","Red"),variation("3","R2","P",v.split(",")[1])],[]);assert.ok(codes(p).has("attribute_invalid"));assert.equal(p.ready,false);}
});
