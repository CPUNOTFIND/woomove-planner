/* All examples are fictional product-only records. */
(function(root){
const h=["ID","Type","SKU","Name","Parent","Regular price","Sale price","Stock","Attribute 1 name","Attribute 1 value(s)","Attribute 1 visible","Attribute 1 global"];
const encode=rows=>[h,...rows].map(r=>r.map(x=>/[",\r\n]/.test(String(x??""))?'"'+String(x??"").replaceAll('"','""')+'"':String(x??"")).join(",")).join("\r\n")+"\r\n";
const source=[
["101","variable","BAG-100","Harbor canvas bag","","","","","Color","Blue, Red","1","0"],
["102","variation","BAG-100-BLUE","Harbor canvas bag - Blue","id:101","26.00","","8","Color","Blue","1","0"],
["109","variation","BAG-100-RED","Harbor canvas bag - Red","BAG-100","26.00","","4","Color","Red","1","0"],
["103","simple","0007","Grid notebook","","12.50","","15","","","",""],
["104","variable","MUG-200","Morning mug","","","","","Color","Black, White","1","0"],
["105","variation","MUG-200-BLACK","Morning mug - Black","id:104","16.50","","4","Color","Black","1","0"],
["106","simple","BOOK-101","Pocket guide","","9.90","","10","","","",""]
];
const target=[
["500","variable","BAG-100","Canvas bag","","","","","Color","Blue, Red, Green","1","0"],
["501","variation","BAG-100-BLUE","Canvas bag - Blue","id:500","29.00","","11","Color","Blue","1","0"],
["502","variation","BAG-100-GREEN","Canvas bag - Green","BAG-100","29.00","","5","Color","Green","1","0"],
["700","simple","0007","Grid notebook","","13.00","","20","","","",""],
["101","simple","KEEP-PEN","Target-only pen","","2.50","","30","","","",""]
];
const bad=source.map(x=>[...x]);bad[2][4]="id:9999";
root.WooMoveDemo=Object.freeze({source:encode(source),target:encode(target),badSource:encode(bad)});
})(typeof globalThis!=="undefined"?globalThis:this);
