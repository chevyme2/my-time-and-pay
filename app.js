
"use strict";

const $ = id => document.getElementById(id);
const money = n => Number(n).toLocaleString("en-US", {
  style: "currency", currency: "USD"
});
const hours = n => Number(n.toFixed(2));
const uid = () => crypto.randomUUID();
const dateKey = d => {
  return d.getFullYear() + "-" +
    String(d.getMonth()+1).padStart(2,"0") + "-" +
    String(d.getDate()).padStart(2,"0");
};
const parseDate = s => new Date(s + "T12:00:00");
const addDays = (d,n) => {
  const x = new Date(d);
  x.setDate(x.getDate()+n);
  return x;
};
const weekStart = (d,first) =>
  addDays(d,-((d.getDay()-first+7)%7));

const KEY = "myTimeAndPay.v1";

let data = {
  records: [],
  companies: [
    {id:"default",name:"Default Company",rate:46.98}
  ]
};

try {
  const saved = localStorage.getItem(KEY);
  if(saved) data = JSON.parse(saved);
} catch(e) {
  alert("Could not load saved records. Check your backup.");
}

let payrollWeek = weekStart(new Date(),1);
let unemploymentWeek = weekStart(new Date(),0);

function saveData(){
  try {
    localStorage.setItem(KEY,JSON.stringify(data));
    return true;
  } catch(e){
    alert("Storage failed. Export a backup immediately.");
    return false;
  }
}

function showPage(page){
  document.querySelectorAll("main section").forEach(s =>
    s.classList.toggle("hidden",s.id!==page)
  );
  renderAll();
  window.scrollTo(0,0);
}

function minutes(t){
  if(!/^\d{2}:\d{2}$/.test(t)) return NaN;
  const [h,m] = t.split(":").map(Number);
  return h*60+m;
}

function calculatePay(){
  const date = $("workDate").value;
  const rate = Number($("rate").value);
  const start = minutes($("startTime").value);
  let end = minutes($("endTime").value);
  const lunch = Number($("lunch").value);

  if(!date || !Number.isFinite(start) ||
     !Number.isFinite(end) ||
     !Number.isFinite(rate) || rate<0 ||
     !Number.isInteger(lunch) || lunch<0){
    throw Error("Check date, times, rate and lunch.");
  }

  if(end<start) end+=1440;
  const duration=end-start;

  if(duration<=0 || lunch>=duration){
    throw Error("Check shift length and lunch.");
  }

  let lunchAt = start +
    Math.floor((duration-lunch)/2);

  if($("lunchStart").value){
    lunchAt=minutes($("lunchStart").value);
    if(lunchAt<start) lunchAt+=1440;
    if(lunchAt<start || lunchAt+lunch>end){
      throw Error("Lunch must be inside the shift.");
    }
  }

  let reg=0,ot=0,dt=0,worked=0;
  const holiday=$("holiday").checked;
  const day=parseDate(date).getDay();

  for(let m=start;m<end;m++){
    if(m>=lunchAt && m<lunchAt+lunch) continue;

    const clock=m%1440;
    const weekday=(day+Math.floor(m/1440))%7;
    const weekend=weekday===0 || weekday===6;

    if(holiday || worked>=720){
      dt++;
    }else if(weekend || worked>=480 ||
             clock<360 || clock>=1320){
      ot++;
    }else{
      reg++;
    }
    worked++;
  }

  reg/=60;
  ot/=60;
  dt/=60;

  if($("manualOverride").checked){
    reg=Number($("manualRegular").value);
    ot=Number($("manualOT").value);
    dt=Number($("manualDT").value);

    if([reg,ot,dt].some(n=>!Number.isFinite(n)||n<0)){
      throw Error("Check manually entered hours.");
    }
  }

  const gross=Math.round(
    (reg*rate+ot*rate*1.5+dt*rate*2)*100
  )/100;

  return {
    regular:reg,
    overtime:ot,
    doubleTime:dt,
    totalHours:reg+ot+dt,
    gross
  };
}

function calculatePreview(){
  try{
    const p=calculatePay();
    $("previewRegular").textContent=hours(p.regular);
    $("previewOT").textContent=hours(p.overtime);
    $("previewDT").textContent=hours(p.doubleTime);
    $("previewPay").textContent=money(p.gross);
    return p;
  }catch(e){
    $("previewPay").textContent="Check entries";
    return null;
  }
}

function resetEntry(){
  $("entryForm").reset();
  $("editId").value="";
  $("workDate").value=dateKey(new Date());
  $("rate").value=46.98;
  $("lunch").value=30;
  $("photo").value="";
  $("scanText").value="";
  $("scanStatus").textContent="";
  $("photoPreview").classList.add("hidden");
  $("overrideFields").classList.add("hidden");
  populateCompanies();
  calculatePreview();
}

function populateCompanies(){
  const selected=$("companySelect").value;
  $("companySelect").replaceChildren();

  data.companies.forEach(c=>{
    const option=document.createElement("option");
    option.value=c.id;
    option.textContent=c.name;
    $("companySelect").append(option);
  });

  if(data.companies.some(c=>c.id===selected)){
    $("companySelect").value=selected;
  }
}

$("companySelect").addEventListener("change",()=>{
  const c=data.companies.find(
    c=>c.id===$("companySelect").value
  );
  if(c) $("rate").value=c.rate;
  calculatePreview();
});

$("manualOverride").addEventListener("change",()=>{
  const enabled=$("manualOverride").checked;

  if(enabled){
    $("manualOverride").checked=false;
    const p=calculatePreview();
    $("manualOverride").checked=true;

    if(p){
      $("manualRegular").value=hours(p.regular);
      $("manualOT").value=hours(p.overtime);
      $("manualDT").value=hours(p.doubleTime);
    }
  }

  $("overrideFields").classList.toggle("hidden",!enabled);
  calculatePreview();
});

$("entryForm").addEventListener("input",calculatePreview);

$("entryForm").addEventListener("submit",e=>{
  e.preventDefault();

  let p;
  try{p=calculatePay();}
  catch(err){alert(err.message);return;}

  const company=data.companies.find(
    c=>c.id===$("companySelect").value
  );

  const id=$("editId").value || uid();

  const record={
    id,
    date:$("workDate").value,
    companyId:company?.id || "",
    company:company?.name || "Other",
    rate:Number($("rate").value),
    start:$("startTime").value,
    end:$("endTime").value,
    lunch:Number($("lunch").value),
    lunchStart:$("lunchStart").value,
    holiday:$("holiday").checked,
    manual:$("manualOverride").checked,
    notes:$("notes").value,
    ...p
  };

  const old=data.records;
  data.records=old.filter(r=>r.id!==id);
  data.records.push(record);

  if(!saveData()){
    data.records=old;
    return;
  }

  payrollWeek=weekStart(parseDate(record.date),1);
  unemploymentWeek=weekStart(parseDate(record.date),0);

  alert("Time card saved: "+money(record.gross));
  resetEntry();
  showPage("dashboard");
});

function sumRecords(records){
  return records.reduce((a,r)=>{
    a.regular+=r.regular;
    a.overtime+=r.overtime;
    a.doubleTime+=r.doubleTime;
    a.totalHours+=r.totalHours;
    a.gross+=r.gross;
    return a;
  },{
    regular:0,overtime:0,doubleTime:0,
    totalHours:0,gross:0
  });
}

function recordsForWeek(start){
  const first=dateKey(start);
  const last=dateKey(addDays(start,6));
  return data.records.filter(
    r=>r.date>=first && r.date<=last
  );
}

function weekLabel(start){
  const fmt=d=>d.toLocaleDateString("en-US",{
    month:"short",day:"numeric",year:"numeric"
  });
  return fmt(start)+" – "+fmt(addDays(start,6));
}

function changeWeek(n){
  payrollWeek=addDays(payrollWeek,n*7);
  renderDashboard();
}

function changeUnemploymentWeek(n){
  unemploymentWeek=addDays(unemploymentWeek,n*7);
  renderUnemployment();
}

function renderDashboard(){
  const p=sumRecords(recordsForWeek(payrollWeek));

  $("weekLabel").textContent=weekLabel(payrollWeek);
  $("weeklyPay").textContent=money(p.gross);
  $("weeklyRegular").textContent=hours(p.regular);
  $("weeklyOT").textContent=hours(p.overtime);
  $("weeklyDT").textContent=hours(p.doubleTime);
  $("weeklyHours").textContent=hours(p.totalHours);

  const year=new Date().getFullYear();
  const today=dateKey(new Date());

  const y=sumRecords(data.records.filter(
    r=>r.date.startsWith(String(year)) && r.date<=today
  ));

  $("yearlyPay").textContent=money(y.gross);
  $("yearlyHours").textContent=
    hours(y.totalHours)+" hours worked";
}

function renderUnemployment(){
  const records=recordsForWeek(unemploymentWeek);
  const p=sumRecords(records);

  $("unemploymentWeek").textContent=
    weekLabel(unemploymentWeek);
  $("unemploymentPay").textContent=money(p.gross);
  $("unemploymentHours").textContent=hours(p.totalHours);
  $("unemploymentDays").textContent=
    new Set(records.filter(r=>r.totalHours>0)
      .map(r=>r.date)).size;

  renderRecords("unemploymentRecords",records);
}

function makeButton(label,fn,style=""){
  const b=document.createElement("button");
  b.textContent=label;
  b.className=style;
  b.type="button";
  b.addEventListener("click",fn);
  return b;
}

function makeText(tag,text,style=""){
  const e=document.createElement(tag);
  e.textContent=text;
  e.className=style;
  return e;
}

function renderRecords(target,records){
  const box=$(target);
  box.replaceChildren();

  if(!records.length){
    box.append(makeText("p","No time cards saved.","muted"));
    return;
  }

  [...records].sort((a,b)=>
    b.date.localeCompare(a.date)
  ).forEach(r=>{
    const card=document.createElement("div");
    card.className="card";

    card.append(
      makeText("h2",r.company),
      makeText("p",r.date+" | "+r.start+" – "+r.end),
      makeText("h2",money(r.gross)),
      makeText("p",
        hours(r.regular)+" regular / "+
        hours(r.overtime)+" OT / "+
        hours(r.doubleTime)+" DT"
      ),
      makeText("p","Total: "+hours(r.totalHours)+" hrs"),
      makeText("p",r.notes || "","muted")
    );

    const actions=document.createElement("div");
    actions.className="actions";

    actions.append(
      makeButton("Edit",()=>editRecord(r.id)),
      makeButton("Delete",()=>deleteRecord(r.id),"danger")
    );

    card.append(actions);
    box.append(card);
  });
}

function editRecord(id){
  const r=data.records.find(x=>x.id===id);
  if(!r) return;

  resetEntry();
  $("editId").value=r.id;
  $("workDate").value=r.date;
  $("companySelect").value=r.companyId;
  $("rate").value=r.rate;
  $("startTime").value=r.start;
  $("endTime").value=r.end;
  $("lunch").value=r.lunch;
  $("lunchStart").value=r.lunchStart || "";
  $("holiday").checked=r.holiday;
  $("notes").value=r.notes || "";

  $("manualOverride").checked=r.manual;
  $("overrideFields").classList.toggle("hidden",!r.manual);

  $("manualRegular").value=r.regular;
  $("manualOT").value=r.overtime;
  $("manualDT").value=r.doubleTime;

  showPage("entry");
  calculatePreview();
}

function deleteRecord(id){
  if(!confirm("Delete this time card?")) return;
  const old=data.records;
  data.records=old.filter(r=>r.id!==id);
  if(!saveData()) data.records=old;
  renderAll();
}

let editingCompany=null;

$("companyForm").addEventListener("submit",e=>{
  e.preventDefault();

  const name=$("companyName").value.trim();
  const rate=Number($("companyRate").value);

  if(!name || !Number.isFinite(rate) || rate<0){
    alert("Enter a valid company and pay rate.");
    return;
  }

  const old=[...data.companies];

  if(editingCompany){
    data.companies=data.companies.map(c=>
      c.id===editingCompany?{...c,name,rate}:c
    );
  }else{
    data.companies.push({id:uid(),name,rate});
  }

  if(!saveData()){
    data.companies=old;
    return;
  }

  editingCompany=null;
  $("companyForm").reset();
  renderAll();
});

function renderCompanies(){
  const box=$("companyList");
  box.replaceChildren();

  data.companies.forEach(c=>{
    const card=document.createElement("div");
    card.className="card";

    card.append(
      makeText("h2",c.name),
      makeText("p",money(c.rate)+" per hour"),
      makeButton("Edit rate",()=>{
        editingCompany=c.id;
        $("companyName").value=c.name;
        $("companyRate").value=c.rate;
        window.scrollTo(0,0);
      })
    );

    box.append(card);
  });
}

function populateYears(){
  const select=$("historyYear");
  const selected=select.value;
  const years=new Set([String(new Date().getFullYear())]);

  data.records.forEach(r=>years.add(r.date.slice(0,4)));
  select.replaceChildren();

  [...years].sort().reverse().forEach(y=>{
    const option=document.createElement("option");
    option.value=y;
    option.textContent=y;
    select.append(option);
  });

  if(years.has(selected)) select.value=selected;
}

function filteredHistory(){
  const year=$("historyYear").value;
  const month=$("historyMonth").value;

  return data.records.filter(r=>
    r.date.slice(0,4)===year &&
    (month==="all" || Number(r.date.slice(5,7))===Number(month))
  );
}

function renderHistory(){
  const records=filteredHistory();
  const p=sumRecords(records);
  $("historyTotal").textContent=money(p.gross);
  renderRecords("historyList",records);
}

function downloadFile(name,content,type){
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function exportCSV(){
  const quote=v=>{
    let s=String(v??"");
    if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };

  const rows=[[
    "Date","Company","Rate","Start","End",
    "Lunch minutes","Regular","Overtime",
    "Double time","Total hours","Gross","Notes"
  ]];

  filteredHistory().forEach(r=>rows.push([
    r.date,r.company,r.rate,r.start,r.end,
    r.lunch,hours(r.regular),hours(r.overtime),
    hours(r.doubleTime),hours(r.totalHours),
    r.gross,r.notes
  ]));

  downloadFile(
    "Time-and-Pay-"+$("historyYear").value+".csv",
    rows.map(r=>r.map(quote).join(",")).join("\r\n"),
    "text/csv"
  );
}

function backupData(){
  downloadFile(
    "Time-and-Pay-Backup-"+dateKey(new Date())+".json",
    JSON.stringify(data,null,2),
    "application/json"
  );
}

$("restoreFile").addEventListener("change",async e=>{
  const file=e.target.files[0];
  if(!file) return;

  try{
    const restored=JSON.parse(await file.text());

    if(!Array.isArray(restored.records) ||
       !Array.isArray(restored.companies) ||
       !restored.companies.length){
      throw Error("Invalid backup.");
    }

    for(const r of restored.records){
      if(!r.id || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        ["regular","overtime","doubleTime","totalHours","gross"]
        .some(k=>!Number.isFinite(r[k])||r[k]<0)){
        throw Error("Invalid record in backup.");
      }
    }

    if(!confirm("Replace current records with this backup?")){
      return;
    }

    const old=data;
    data=restored;

    if(!saveData()){
      data=old;
      return;
    }

    resetEntry();
    renderAll();
    alert("Backup restored.");
  }catch(err){
    alert("Restore failed: "+err.message);
  }finally{
    e.target.value="";
  }
});

let photoURL=null;

$("photo").addEventListener("change",()=>{
  const file=$("photo").files[0];
  if(!file) return;

  if(photoURL) URL.revokeObjectURL(photoURL);
  photoURL=URL.createObjectURL(file);

  $("photoPreview").src=photoURL;
  $("photoPreview").classList.remove("hidden");
  $("scanStatus").textContent="Photo ready.";
});

async function scanCard(){
  const file=$("photo").files[0];

  if(!file){
    alert("Take or select a time card photo first.");
    return;
  }

  if(!("TextDetector" in window)){
    $("scanStatus").textContent=
      "Automatic text recognition is not supported "+
      "by this browser. Use your Samsung Gallery "+
      "text extraction or enter the hours manually.";
    return;
  }

  try{
    $("scanStatus").textContent="Reading time card...";
    const bitmap=await createImageBitmap(file);
    const detector=new TextDetector();
    const results=await detector.detect(bitmap);
    bitmap.close();

    $("scanText").value=results.map(
      r=>r.rawValue
    ).join("\n");

    $("scanStatus").textContent=
      "Review recognized text and enter the correct "+
      "date, start and finish times before saving.";
  }catch(e){
    $("scanStatus").textContent=
      "Scan unsuccessful. Enter the hours manually.";
  }
}

function renderAll(){
  populateCompanies();
  populateYears();
  renderDashboard();
  renderUnemployment();
  renderCompanies();
  renderHistory();
}

resetEntry();
renderAll();

if("serviceWorker" in navigator){
  navigator.serviceWorker.register("./sw.js")
    .catch(()=>console.log("Offline setup pending."));
}

// Upgraded time card scanner

async function loadOCR() {
  if (window.Tesseract) return;

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function fillScannedCard(text) {
  const clean = text.replace(/\r/g, "");

  function readPunch(label) {
    const pattern = new RegExp(
      label +
      "\\s*[:\\-]?\\s*" +
      "(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})" +
      "\\s+(\\d{1,2}):(\\d{2})\\s*(AM|PM)?",
      "i"
    );

    const m = clean.match(pattern);
    if (!m) return null;

    let h = Number(m[4]);
    const min = Number(m[5]);
    const period = (m[6] || "").toUpperCase();

    if (period === "PM" && h < 12) h += 12;
    if (period === "AM" && h === 12) h = 0;

    if (h > 23 || min > 59) return null;

    return {
      date: m[3] + "-" +
        m[1].padStart(2, "0") + "-" +
        m[2].padStart(2, "0"),
      time: String(h).padStart(2, "0") +
        ":" + m[5]
    };
  }

  const start = readPunch("Clock\\s*In");
  const end = readPunch("Clock\\s*Out");
  const mealStart = readPunch("Meal\\s*Start");
  const mealEnd = readPunch("Meal\\s*End");

  if (start) {
    $("workDate").value = start.date;
    $("startTime").value = start.time;
  }

  if (end) {
    $("endTime").value = end.time;
  }

  if (mealStart && mealEnd) {
    let lunchMinutes =
      minutes(mealEnd.time) -
      minutes(mealStart.time);

    if (lunchMinutes < 0) lunchMinutes += 1440;

    $("lunch").value = lunchMinutes;
    $("lunchStart").value = mealStart.time;
  }

  function readHours(code) {
    const pattern = new RegExp(
      code +
      "\\s*[-–]?\\s*HRS\\s*" +
      "Amount\\s*[:]?\\s*(\\d+(?:\\.\\d+)?)",
      "i"
    );

    const match = clean.match(pattern);
    return match ? Number(match[1]) : null;
  }

  const reg = readHours("REG");
  const ot = readHours("OT");
  const dt = readHours("DT");

  if (reg !== null && start && end) {
    const wasManual = $("manualOverride").checked;
    $("manualOverride").checked = false;
    const p = calculatePreview();
    $("manualOverride").checked = wasManual;

    const total = reg + (ot || 0) + (dt || 0);

    if (p && Math.abs(total - p.totalHours) < 0.02) {
      $("manualOverride").checked = true;
      $("overrideFields").classList.remove("hidden");
      $("manualRegular").value = reg;
      $("manualOT").value = ot || 0;
      $("manualDT").value = dt || 0;
    }
  }

  calculatePreview();

  return Boolean(start && end);
}

scanCard = async function () {
  const file = $("photo").files[0];

  if (!file) {
    alert("Take or select a time card photo first.");
    return;
  }

  $("scanStatus").textContent =
    "Loading scanner. Please wait...";

  let worker;

  try {
    await loadOCR();

    worker = await Tesseract.createWorker("eng", 1, {
      logger: message => {
        if (message.status === "recognizing text") {
          $("scanStatus").textContent =
            "Reading time card: " +
            Math.round(message.progress * 100) + "%";
        }
      }
    });

    const result = await worker.recognize(file);
    const text = result.data.text;

    $("scanText").value = text;

    const filled = fillScannedCard(text);

    $("scanStatus").textContent = filled
      ? "Scan complete. Review all dates, times and hours before saving."
      : "Text detected. Some fields could not be filled. Review and enter missing information.";

  } catch (error) {
    $("scanStatus").textContent =
      "Scanner failed. Check your internet connection and try again.";
  } finally {
    if (worker) await worker.terminate();
  }
};

// Connect recognized text to payroll

const processButton = document.createElement("button");

processButton.type = "button";
processButton.textContent = "Process Text & Calculate";
processButton.style.width = "100%";
processButton.style.marginTop = "12px";
processButton.style.padding = "15px";
processButton.style.background = "#193b30";
processButton.style.color = "white";
processButton.style.borderRadius = "10px";

$("scanText").insertAdjacentElement(
  "afterend", processButton
);

processButton.addEventListener("click", function () {
  const text = $("scanText").value.trim();

  if (!text) {
    alert("Paste or scan your time card text first.");
    return;
  }

  try {
    const filled = fillScannedCard(text);

    if (!filled) {
      $("scanStatus").textContent =
        "Could not find clock-in and clock-out times.";
      alert("Check the time card text and try again.");
      return;
    }

    const result = calculatePreview();

    if (!result) {
      alert("Check the extracted dates and hours.");
      return;
    }

    $("scanStatus").textContent =
      "Calculated: " +
      hours(result.totalHours) +
      " hours | Gross pay: " +
      money(result.gross);

    $("workDate").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    alert(
      "Regular: " + hours(result.regular) +
      "\nOvertime: " + hours(result.overtime) +
      "\nDouble time: " + hours(result.doubleTime) +
      "\nGross pay: " + money(result.gross) +
      "\n\nReview before saving."
    );

  } catch (error) {
    alert("Processing failed: " + error.message);
  }
});

// Gemini AI Time Card Scanner

let scannerPassword = "";
let aiScanBusy = false;

scanCard = async function () {
  if (aiScanBusy) return;

  const file = $("photo").files[0];

  if (!file) {
    alert("Take or select a time card photo first.");
    return;
  }

  if (!scannerPassword) {
    scannerPassword = prompt(
      "Enter your scanner password:"
    ) || "";

    if (!scannerPassword) return;
  }

  aiScanBusy = true;

  try {
    $("scanStatus").textContent =
      "Preparing time card photo...";

    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1, 2000 / Math.max(bitmap.width, bitmap.height)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);

    canvas.getContext("2d").drawImage(
      bitmap, 0, 0, canvas.width, canvas.height
    );

    bitmap.close();

    const image = canvas
      .toDataURL("image/jpeg", 0.9)
      .split(",")[1];

    $("scanStatus").textContent =
      "AI is reading your time card. Please wait...";

    const response = await fetch(
      "https://timecardscanner.chevyme2.workers.dev",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization":
            "Bearer " + scannerPassword
        },
        body: JSON.stringify({
          image: image,
          mimeType: "image/jpeg"
        })
      }
    );

    const result = await response.json();

    if (response.status === 401) {
      scannerPassword = "";
    }

    if (!response.ok || !result.text) {
      throw new Error(
        result.error || "AI scanner failed"
      );
    }

    $("scanText").value = result.text;

    $("manualOverride").checked = false;
    $("overrideFields").classList.add("hidden");
    $("workDate").value = "";
    $("startTime").value = "";
    $("endTime").value = "";
    $("lunch").value = "";
    $("lunchStart").value = "";
    $("holiday").checked = false;

    const filled = fillScannedCard(result.text);

    const companyMatch = result.text.match(
      /Company\s*[:\-]?\s*\n([^\n]+)/i
    );

    if (companyMatch) {
      const name = companyMatch[1].trim().toLowerCase();

      const company = data.companies.find(
        c => c.name.toLowerCase() === name
      );

      if (company) {
        $("companySelect").value = company.id;
        $("rate").value = company.rate;
      }
    }

    const pay = calculatePreview();

    if (filled && pay && $("lunch").value !== "") {
      $("scanStatus").textContent =
        "AI scan complete! " +
        hours(pay.totalHours) + " hours | " +
        money(pay.gross) +
        ". Review company, lunch and hours before saving.";
    } else {
      $("scanStatus").textContent =
        "AI read the card. Check and complete missing fields.";
    }

  } catch (error) {
    $("scanStatus").textContent =
      "AI scanner error: " + error.message;

    alert(error.message);

  } finally {
    aiScanBusy = false;
  }
};
