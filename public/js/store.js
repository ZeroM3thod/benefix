/* Benefix — local data layer.
   All records live in the device's localStorage. Nothing is sent anywhere.
   Amounts are stored as integers in paisa (never floating point). */
(function(){
"use strict";
var K={
  txn:'benefix_transactions',
  people:'benefix_people',
  due:'benefix_due_entries',
  set:'benefix_settings'
};
var MAX=10000000000; /* ৳10,00,00,000 in paisa */

function read(k,fb){try{var v=localStorage.getItem(k);return v?JSON.parse(v):fb}catch(e){return fb}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function uid(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)}
function pad(n){return String(n).padStart(2,'0')}

function parseISO(s){var a=String(s).split('-');return new Date(+a[0],+a[1]-1,+a[2])}
function todayISO(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function yesterdayISO(){var d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function dayLabel(iso){
  if(iso===todayISO())return 'Today';
  if(iso===yesterdayISO())return 'Yesterday';
  var d=parseISO(iso),o={day:'numeric',month:'short'};
  if(d.getFullYear()!==new Date().getFullYear())o.year='numeric';
  return d.toLocaleDateString('en-GB',o);
}
function shortDate(iso){return parseISO(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}
function fullDate(iso){return parseISO(iso).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}
function fmtDateTime(ts){
  var d=new Date(ts);
  if(isNaN(d.getTime()))return '\u2014';
  return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+', '+d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
}
function fmt(p){var t=p/100,c=p%100;return '৳'+t.toLocaleString('en-IN',{minimumFractionDigits:c?2:0,maximumFractionDigits:2})}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

/* Wallet direction of a due entry: +1 money in, −1 money out (when it updates the wallet) */
var DIR={gave:-1,received_back:1,took:1,paid_back:-1};
/* Effect on the person's net due: +1 they owe me more, −1 they owe me less */
var EFF={gave:1,received_back:-1,took:-1,paid_back:1};
var DUE_LABEL={gave:'I gave',received_back:'I received back',took:'I took',paid_back:'I paid back'};

/* ---------- CSV parsing (handles quoted fields, "" escapes, \r\n) ---------- */
function parseCSV(text){
  text=String(text).replace(/^\ufeff/,'');
  var rows=[],row=[],cur='',q=false,i,c;
  for(i=0;i<text.length;i++){
    c=text[i];
    if(q){
      if(c==='"'){if(text[i+1]==='"'){cur+='"';i++;}else q=false;}
      else cur+=c;
    }else{
      if(c==='"')q=true;
      else if(c===','){row.push(cur);cur='';}
      else if(c==='\n'){row.push(cur);cur='';if(row.length>1||row[0]!=='')rows.push(row);row=[];}
      else if(c==='\r'){/* skip */}
      else cur+=c;
    }
  }
  if(cur!==''||row.length){row.push(cur);if(row.length>1||row[0]!=='')rows.push(row);}
  return rows;
}

var B={
  MAX:MAX,
  parseISO:parseISO,todayISO:todayISO,dayLabel:dayLabel,shortDate:shortDate,
  fullDate:fullDate,fmtDateTime:fmtDateTime,fmt:fmt,esc:esc,DUE_LABEL:DUE_LABEL,

  /* ---------- settings ---------- */
  getSetting:function(k,fb){var s=read(K.set,{});return s[k]===undefined?fb:s[k]},
  setSetting:function(k,v){var s=read(K.set,{});s[k]=v;write(K.set,s)},

  /* ---------- transactions: {id,type:'income'|'expense',amount_paisa,category,note,txn_date,created_at,updated_at} ---------- */
  listTxns:function(){return read(K.txn,[])},
  getTxn:function(id){return this.listTxns().filter(function(t){return t.id===id})[0]||null},
  addTxn:function(t){
    var l=this.listTxns();
    t.id=uid();t.created_at=Date.now();t.updated_at=t.created_at;
    l.push(t);write(K.txn,l);return t;
  },
  updateTxn:function(id,patch){
    var l=this.listTxns();
    l.forEach(function(t){if(t.id===id){for(var k in patch)t[k]=patch[k];t.updated_at=Date.now()}});
    write(K.txn,l);
  },
  deleteTxn:function(id){write(K.txn,this.listTxns().filter(function(t){return t.id!==id}))},

  /* ---------- people: {id,name,phone,address,created_at} ---------- */
  listPeople:function(){return read(K.people,[])},
  getPerson:function(id){return this.listPeople().filter(function(p){return p.id===id})[0]||null},
  addPerson:function(name,phone,address){
    var l=this.listPeople();
    var p={id:uid(),name:name,phone:(phone||'').trim(),address:(address||'').trim(),created_at:Date.now()};
    l.push(p);write(K.people,l);return p;
  },
  updatePerson:function(id,patch){
    var l=this.listPeople();
    l.forEach(function(p){if(p.id===id){for(var k in patch)p[k]=patch[k]}});
    write(K.people,l);
  },
  /* removes the person and every due entry linked to them */
  deletePerson:function(id){
    write(K.people,this.listPeople().filter(function(p){return p.id!==id}));
    write(K.due,read(K.due,[]).filter(function(d){return d.person_id!==id}));
  },

  /* ---------- due entries: {id,person_id,type,amount_paisa,entry_date,return_date,note,affects_wallet,created_at,updated_at} ---------- */
  listDues:function(personId){
    var l=read(K.due,[]);
    return personId?l.filter(function(d){return d.person_id===personId}):l;
  },
  addDue:function(d){
    var l=this.listDues();
    d.id=uid();d.created_at=Date.now();d.updated_at=d.created_at;
    l.push(d);write(K.due,l);return d;
  },
  updateDue:function(id,patch){
    var l=read(K.due,[]);
    l.forEach(function(d){if(d.id===id){for(var k in patch)d[k]=patch[k];d.updated_at=Date.now()}});
    write(K.due,l);
  },
  deleteDue:function(id){write(K.due,read(K.due,[]).filter(function(d){return d.id!==id}))},

  /* ---------- derived numbers (always calculated from records) ---------- */
  balance:function(){
    var b=0;
    this.listTxns().forEach(function(t){b+=t.type==='income'?t.amount_paisa:-t.amount_paisa});
    this.listDues().forEach(function(d){if(d.affects_wallet)b+=DIR[d.type]*d.amount_paisa});
    return b;
  },
  monthTotals:function(y,m){
    var mi=0,mo=0;
    function inm(iso){var d=parseISO(iso);return d.getFullYear()===y&&d.getMonth()===m}
    this.listTxns().forEach(function(t){
      if(!inm(t.txn_date))return;
      if(t.type==='income')mi+=t.amount_paisa;else mo+=t.amount_paisa;
    });
    this.listDues().forEach(function(d){
      if(!d.affects_wallet||!inm(d.entry_date))return;
      if(DIR[d.type]>0)mi+=d.amount_paisa;else mo+=d.amount_paisa;
    });
    return {in_:mi,out:mo};
  },
  spentByCategory:function(y,m){
    var r={Food:0,Transport:0,other:0,total:0};
    this.listTxns().forEach(function(t){
      if(t.type!=='expense')return;
      var d=parseISO(t.txn_date);
      if(d.getFullYear()!==y||d.getMonth()!==m)return;
      r.total+=t.amount_paisa;
      if(t.category==='Food')r.Food+=t.amount_paisa;
      else if(t.category==='Transport')r.Transport+=t.amount_paisa;
      else r.other+=t.amount_paisa;
    });
    return r;
  },
  monthlySpending:function(n){
    var out=[],now=new Date();
    for(var i=n-1;i>=0;i--){
      var d=new Date(now.getFullYear(),now.getMonth()-i,1);
      var y=d.getFullYear(),m=d.getMonth(),sum=0;
      this.listTxns().forEach(function(t){
        if(t.type!=='expense')return;
        var pd=parseISO(t.txn_date);
        if(pd.getFullYear()===y&&pd.getMonth()===m)sum+=t.amount_paisa;
      });
      out.push({
        label:d.toLocaleString('en-US',{month:'short'}),
        full:d.toLocaleString('en-US',{month:'long',year:'numeric'}),
        value:sum
      });
    }
    return out;
  },
  netOf:function(entries){
    var n=0;entries.forEach(function(e){n+=EFF[e.type]*e.amount_paisa});return n;
  },
  duesSummary:function(){
    var s=this;
    return this.listPeople().map(function(p){
      var es=s.listDues(p.id),le=null;
      es.forEach(function(e){if(!le||e.entry_date>le)le=e.entry_date});
      return {p:p,net:s.netOf(es),entries:es,last:le};
    });
  },

  /* ---------- CSV export ---------- */
  exportCSV:function(){
    var rows=[['Record type','Category / Source','Person','Phone','Address','Note','Date','Return date','Updates wallet','Amount (BDT)']];
    this.listTxns().forEach(function(t){
      rows.push([t.type==='income'?'Money in':'Expense',t.category||'','','','',t.note||'',t.txn_date,'','',(t.amount_paisa/100).toFixed(2)]);
    });
    this.listPeople().forEach(function(p){
      rows.push(['Person','','',p.name,p.phone||'',p.address||'','','','','']);
    });
    this.listDues().forEach(function(d){
      var p=this.getPerson(d.person_id);
      rows.push(['Due \u2014 '+d.type,'',p?p.name:'',(p&&p.phone)||'',(p&&p.address)||'',d.note||'',d.entry_date,d.return_date||'',d.affects_wallet?'yes':'no',(d.amount_paisa/100).toFixed(2)]);
    },this);
    var csv='\ufeff'+rows.map(function(r){
      return r.map(function(c){return '"'+String(c).replace(/"/g,'""')+'"'}).join(',');
    }).join('\r\n');
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='benefix-export.csv';
    document.body.appendChild(a);a.click();a.remove();
  },

  /* ---------- CSV restore: parses an exported file into fresh records ---------- */
  restoreCSV:function(text){
    var rows=parseCSV(text);
    if(!rows.length)return {error:'The file is empty'};
    var head=rows[0].map(function(h){return String(h).trim().toLowerCase()});
    function col(n){return head.indexOf(n)}
    var iT=col('record type'),iC=col('category / source'),iP=col('person'),
        iPh=col('phone'),iA=col('address'),iN=col('note'),iD=col('date'),
        iR=col('return date'),iW=col('updates wallet'),iM=col('amount (bdt)');
    if(iT<0||iD<0||iM<0)return {error:'Not a Benefix export file'};
    var txns=[],people=[],dues=[],byName={},skipped=0;
    function person(name,phone,address){
      name=String(name||'').trim();
      if(!name)return null;
      var key=name.toLowerCase();
      if(!byName[key]){
        byName[key]={id:uid(),name:name,phone:String(phone||'').trim(),address:String(address||'').trim(),created_at:Date.now()};
        people.push(byName[key]);
      }
      return byName[key];
    }
    function val(r,i){return i>=0?String(r[i]||'').trim():''}
    function amount(r){
      var n=parseFloat(val(r,iM).replace(/[^0-9.]/g,''));
      return isNaN(n)?0:Math.round(n*100);
    }
    for(var r=1;r<rows.length;r++){
      var c=rows[r],t=val(c,iT);
      if(!t)continue;
      if(t==='Person'){
        person(val(c,iP),val(c,iPh),val(c,iA));
        continue;
      }
      var a=amount(c);
      var date=val(c,iD);
      var note=val(c,iN);
      var okDate=/^\d{4}-\d{2}-\d{2}$/.test(date);
      if(!okDate||a<=0||a>MAX){skipped++;continue}
      if(t==='Money in'||t==='Expense'){
        txns.push({type:t==='Money in'?'income':'expense',amount_paisa:a,category:val(c,iC)||(t==='Money in'?'Other':'Other'),note:note,txn_date:date,created_at:Date.now(),updated_at:Date.now()});
      }else if(/^Due/.test(t)){
        var type=t.replace(/^Due\s*[\u2014-]?\s*/,'');
        if(!EFF.hasOwnProperty(type)){skipped++;continue}
        var p=person(val(c,iP),val(c,iPh),val(c,iA));
        if(!p){skipped++;continue}
        var rd=val(c,iR);
        dues.push({person_id:p.id,type:type,amount_paisa:a,entry_date:date,
          return_date:/^\d{4}-\d{2}-\d{2}$/.test(rd)?rd:null,note:note,
          affects_wallet:val(c,iW).toLowerCase()==='yes',created_at:Date.now(),updated_at:Date.now()});
      }else skipped++;
    }
    if(!txns.length&&!dues.length&&!people.length)return {error:'No valid records found in the file'};
    return {txns:txns,people:people,dues:dues,skipped:skipped};
  },
  /* replaces everything on the device with the restored records */
  replaceAll:function(d){
    write(K.txn,d.txns||[]);
    write(K.people,d.people||[]);
    write(K.due,d.dues||[]);
  },

  /* ---------- Delete all my data ---------- */
  deleteAll:function(){
    [K.txn,K.people,K.due,K.set].forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
  }
};
window.Benefix=B;
})();
