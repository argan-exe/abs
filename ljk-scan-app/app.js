(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const settingsPanel=$("settingsPanel"), results=$("results");
  const queue=[]; let processing=false, cardId=0;
  const state={cards:[]};

  function el(tag, className, text){
    const node=document.createElement(tag);
    if(className) node.className=className;
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function settings(){
    return {url:$("webAppUrl").value.trim(),token:$("token").value.trim()};
  }
  function loadSettings(){
    $("webAppUrl").value=localStorage.getItem("ljk_webapp_url")||"";
    $("token").value=localStorage.getItem("ljk_token")||"";
    if(!$("webAppUrl").value||!$("token").value) settingsPanel.hidden=false;
    else settingsPanel.hidden=true;
  }
  function saveSettings(){
    const s=settings();
    if(!s.url.endsWith("/exec")){setConnection("URL harus diakhiri /exec.",true);return false;}
    if(!s.token){setConnection("Token belum diisi.",true);return false;}
    localStorage.setItem("ljk_webapp_url",s.url);
    localStorage.setItem("ljk_token",s.token);
    setConnection("Pengaturan tersimpan di browser.",false);
    return true;
  }
  function setConnection(message,error){const n=$("connectionStatus");n.textContent=message;n.style.color=error?"#b42318":"#067647";}
  async function post(payload){
    const s=settings();
    if(!s.url.endsWith("/exec")) throw new Error("Isi Web App URL yang benar (harus berakhiran /exec).");
    if(!s.token) throw new Error("Token belum diisi.");
    const response=await fetch(s.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...payload,token:s.token})});
    const raw=await response.text();
    let data;
    try{data=JSON.parse(raw);}catch(_){throw new Error("Respons server bukan JSON: "+raw.slice(0,180));}
    if(!response.ok||!data.ok) throw new Error(data.error||"Permintaan gagal ("+response.status+").");
    return data;
  }
  function updateCounter(){
    $("counter").textContent=state.cards.length+" file";
    $("saveAll").disabled=!state.cards.some(c=>c.status==="ready"&&!c.saved);
  }
  function setStatus(card,status,message){
    card.status=status; card.statusText=message;
    card.statusNode.className="status "+(status==="error"?"error":status==="ready"?"ok":status==="busy"?"busy":"");
    card.statusNode.textContent=message;
    card.retryButton.hidden = status !== "error";
    updateCounter();
  }
  function addCard(file){
    const id=++cardId, article=el("article","result-card"), head=el("div","result-head"), title=el("h3","",file.name), status=el("span","status","Dalam antrean");
    head.append(title,status);
    const body=el("div","card-body"), previewWrap=el("div","preview-wrap"), canvas=el("canvas");
    canvas.width=800; canvas.height=1000; previewWrap.append(canvas);
    const fields=el("div","fields"), nameWrap=el("div"), nameLabel=el("label","", "Nama"), nameInput=el("input"); nameInput.type="text"; nameInput.maxLength=80;
    nameWrap.append(nameLabel,nameInput);
    const fieldRow=el("div","field-row"), classWrap=el("div"), classLabel=el("label","","Kelas"), classInput=el("input"); classInput.type="text"; classWrap.append(classLabel,classInput);
    const ansWrap=el("div"), ansLabel=el("label","","Jawaban (maks. 40; A–E dan spasi)"), ansInput=el("textarea"); ansInput.maxLength=40; ansInput.rows=3; ansInput.spellcheck=false; ansWrap.append(ansLabel,ansInput);
    fieldRow.append(classWrap);
    const chips=el("div","answer-grid"), warnings=el("div","warnings"), error=el("div","error-text"), actions=el("div","card-actions");
    const save=el("button","success","Simpan ke Sheet"), remove=el("button","danger","Hapus dari daftar"), retry=el("button","secondary","Coba lagi");
    retry.hidden=true;
    actions.append(save,retry,remove);
    fields.append(nameWrap,fieldRow,ansWrap,chips,warnings,error,actions);
    body.append(previewWrap,fields); article.append(head,body); results.prepend(article);
    const card={id,file,article,canvas,statusNode:status,nameInput,classInput,ansInput,chips,warnings,error,saveButton:save,retryButton:retry,status:"queued",saved:false,result:null,image:null};
    state.cards.push(card);
    nameInput.addEventListener("input",()=>{if(card.result) card.result.nama=nameInput.value;});
    classInput.addEventListener("input",()=>{if(card.result) card.result.kelas=classInput.value;});
    ansInput.addEventListener("input",()=>{ansInput.value=ansInput.value.toUpperCase().replace(/[^A-E ]/g,"").slice(0,40);if(card.result)card.result.jawaban=ansInput.value;renderChips(card);});
    save.addEventListener("click",()=>saveCard(card));
    retry.addEventListener("click",()=>{if(card.status==="error"){setStatus(card,"queued","Menunggu diproses ulang");queue.push(card);processQueue();}});
    remove.addEventListener("click",()=>{const i=state.cards.indexOf(card);if(i>=0)state.cards.splice(i,1);article.remove();updateCounter();});
    card.renderChips=()=>renderChips(card);
    return card;
  }
  function renderChips(card){
    card.chips.replaceChildren();
    const value=card.ansInput.value, flags=new Set(card.result?.flags?.jawaban||[]);
    for(let i=0;i<40;i++){
      const chip=el("span","chip"+(flags.has(i+1)?" flag":""),(i+1)+":"+(value[i]&&value[i]!==" "?value[i]:"·"));
      card.chips.append(chip);
    }
  }
  function drawPreview(card){
    const canvas=card.canvas,ctx=canvas.getContext("2d"),img=card.image;
    const scale=Math.min(800/img.width,1000/img.height),w=Math.round(img.width*scale),h=Math.round(img.height*scale);
    canvas.width=w;canvas.height=h;ctx.drawImage(img,0,0,w,h);
    const sx=w/1277,sy=h/(img.height*(1277/img.width));
    const draw=(items,color)=>{ctx.strokeStyle=color;ctx.lineWidth=2;for(const p of items){ctx.beginPath();ctx.rect(p.x*sx-5,p.y*sy-5,10,10);ctx.stroke();}};
    draw(card.result.marks.answers,"#16a34a");draw(card.result.marks.names,"#2563eb");draw(card.result.marks.kelas,"#9333ea");
  }
  function loadImage(file){
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file),img=new Image();
      img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
      img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Gambar tidak dapat dibuka."));};
      img.src=url;
    });
  }
  async function waitForCv(){
    const started=Date.now();
    while(Date.now()-started<45000){
      const cv=window.cv;
      if(cv&&cv.Mat) return cv;
      await new Promise(r=>setTimeout(r,150));
    }
    throw new Error("OpenCV belum siap setelah 45 detik. Periksa koneksi internet lalu muat ulang halaman.");
  }
  async function processCard(card){
    setStatus(card,"busy","Membaca LJK…");card.error.textContent="";
    try{
      if(!/^image\/(jpeg|png)$/.test(card.file.type)&&!/\.(jpe?g|png)$/i.test(card.file.name)) throw new Error("Format file harus JPG atau PNG.");
      const img=await loadImage(card.file);card.image=img;
      const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
      const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,c.width,c.height);
      const cv=await waitForCv();
      card.result=window.LJK.readSheet(cv,{data:pixels.data,width:c.width,height:c.height});
      card.nameInput.value=card.result.nama;card.classInput.value=card.result.kelas;card.ansInput.value=card.result.jawaban;
      renderChips(card);drawPreview(card);
      const flags=card.result.flags;
      const warningList=card.result.warnings.slice();
      if(flags.jawaban.length) warningList.push("Tanda ganda pada nomor: "+flags.jawaban.join(", ")+". Pilihan pertama (A–E) dipakai; periksa kembali.");
      if(flags.nama.length) warningList.push("Ada lebih dari satu huruf terisi pada kolom nama: "+flags.nama.join(", ")+".");
      warningList.push("Ambang tinta: "+card.result.debug.thr+" · Kemiringan: "+card.result.debug.skew.toFixed(2)+"°");
      card.warnings.textContent=warningList.join(" ");
      setStatus(card,"ready","Siap diperiksa");
    }catch(err){
      card.error.textContent=err.message||String(err);setStatus(card,"error","Gagal membaca");
    }
  }
  async function processQueue(){
    if(processing)return;processing=true;
    try{
      while(queue.length){
        const card=queue.shift();
        $("queueStatus").textContent="Memproses "+card.file.name+" · sisa antrean "+queue.length;
        await processCard(card);
      }
    }finally{
      processing=false;$("queueStatus").textContent="Antrean selesai. Periksa hasil sebelum menyimpan.";updateCounter();
      // File yang ditambahkan menjelang selesainya loop tetap diambil.
      if(queue.length) processQueue();
    }
  }
  function enqueue(files){
    for(const file of files){const card=addCard(file);queue.push(card);}
    updateCounter();if(queue.length)processQueue();
  }
  async function saveCard(card){
    if(card.saved||card.status!=="ready")return;
    card.saveButton.disabled=true;setStatus(card,"busy","Menyimpan…");card.error.textContent="";
    try{
      const jawaban=card.ansInput.value.toUpperCase().replace(/[^A-E ]/g,"").slice(0,40).padEnd(40," ");
      await post({action:"save",nama:card.nameInput.value.trim().toUpperCase(),kelas:card.classInput.value.trim().toUpperCase(),jawaban,sumber:card.file.name});
      card.saved=true;card.saveButton.disabled=true;card.saveButton.textContent="Tersimpan";
      setStatus(card,"ready","Tersimpan");card.warnings.append(el("span","saved-note"," Data berhasil disimpan ke Google Sheet."));
    }catch(err){card.saveButton.disabled=false;card.error.textContent=err.message;setStatus(card,"ready","Belum tersimpan");}
    updateCounter();
  }
  async function saveAll(){
    const ready=state.cards.filter(c=>c.status==="ready"&&!c.saved);
    if(!ready.length)return;
    $("saveAll").disabled=true;
    for(let i=0;i<ready.length;i++){
      $("queueStatus").textContent="Menyimpan "+(i+1)+" dari "+ready.length+": "+ready[i].file.name;
      await saveCard(ready[i]);
    }
    $("queueStatus").textContent="Proses simpan massal selesai.";updateCounter();
  }

  $("settingsToggle").addEventListener("click",()=>{settingsPanel.hidden=!settingsPanel.hidden;});
  $("saveSettings").addEventListener("click",saveSettings);
  $("testConnection").addEventListener("click",async()=>{
    if(!saveSettings())return;setConnection("Menghubungkan…",false);
    try{const data=await post({action:"ping"});setConnection(data.message||"Koneksi OK.",false);}
    catch(err){setConnection(err.message,true);}
  });
  $("saveAll").addEventListener("click",saveAll);
  $("filePicker").addEventListener("change",e=>{enqueue(e.target.files);e.target.value="";});
  const drop=$("dropzone");
  ["dragenter","dragover"].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.add("drag");}));
  ["dragleave","drop"].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.remove("drag");}));
  drop.addEventListener("drop",e=>enqueue(e.dataTransfer.files));
  loadSettings();updateCounter();
})();
