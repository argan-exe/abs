(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LJK = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TARGET_W = 1277;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const median = values => {
    const a = values.filter(Number.isFinite).slice().sort((x,y)=>x-y);
    if (!a.length) return 0;
    const m = Math.floor(a.length/2);
    return a.length % 2 ? a[m] : (a[m-1]+a[m])/2;
  };
  const groupsByGap = (items, key, gap) => {
    const sorted = items.slice().sort((a,b)=>a[key]-b[key]), groups=[];
    for (const item of sorted) {
      const g=groups[groups.length-1];
      if (!g || item[key]-g[g.length-1][key] > gap) groups.push([item]);
      else g.push(item);
    }
    return groups;
  };
  function cvReady(cv) {
    if (!cv || !cv.Mat) throw new Error("OpenCV belum siap. Muat ulang halaman dan pastikan koneksi internet tersedia.");
  }
  function makeGrayAndBlue(mat) {
    const gray = new Uint8Array(mat.rows*mat.cols), blue = new Uint8Array(mat.rows*mat.cols);
    const d=mat.data;
    for(let i=0,p=0;i<d.length;i+=4,p++){
      // Input RGBA: channel biru berada pada indeks 2.
      blue[p]=d[i+2];
      gray[p]=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);
    }
    return {gray,blue};
  }
  function sampleDisk(blue, w, h, x, y, r) {
    let sum=0,n=0;
    const rr=r*r, x0=Math.max(0,Math.floor(x-r)), x1=Math.min(w-1,Math.ceil(x+r));
    const y0=Math.max(0,Math.floor(y-r)), y1=Math.min(h-1,Math.ceil(y+r));
    for(let yy=y0;yy<=y1;yy++) for(let xx=x0;xx<=x1;xx++){
      const dx=xx-x,dy=yy-y;
      if(dx*dx+dy*dy<=rr){sum+=blue[yy*w+xx];n++;}
    }
    return n ? 255-sum/n : 0;
  }
  function fitAffine(points, iterations, tolerance) {
    // Model x=a0+a1*u+a2*v, y=b0+b1*u+b2*v.
    let p=points.slice(), coeff=null;
    const solve3 = rows => {
      const A=rows.map(r=>r.slice()), n=3;
      for(let i=0;i<n;i++){
        let pivot=i;
        for(let j=i+1;j<n;j++) if(Math.abs(A[j][i])>Math.abs(A[pivot][i])) pivot=j;
        if(Math.abs(A[pivot][i])<1e-8) return null;
        [A[i],A[pivot]]=[A[pivot],A[i]];
        const div=A[i][i]; for(let k=i;k<4;k++) A[i][k]/=div;
        for(let j=0;j<n;j++) if(j!==i){const f=A[j][i];for(let k=i;k<4;k++)A[j][k]-=f*A[i][k];}
      }
      return A.map(r=>r[3]);
    };
    for(let iter=0;iter<iterations;iter++){
      if(p.length<3) break;
      const normal=(field)=>{
        const M=Array.from({length:3},()=>[0,0,0,0]);
        for(const q of p){const z=[1,q.u,q.v], val=q[field];for(let i=0;i<3;i++){for(let j=0;j<3;j++)M[i][j]+=z[i]*z[j];M[i][3]+=z[i]*val;}}
        return solve3(M);
      };
      const ax=normal("x"), ay=normal("y"); if(!ax||!ay) break;
      coeff={ax,ay};
      p=p.filter(q=>{
        const x=ax[0]+ax[1]*q.u+ax[2]*q.v, y=ay[0]+ay[1]*q.u+ay[2]*q.v;
        return Math.hypot(x-q.x,y-q.y)<=tolerance;
      });
    }
    return coeff;
  }
  function latticePoint(c,u,v) {
    return {x:c.ax[0]+c.ax[1]*u+c.ax[2]*v,y:c.ay[0]+c.ay[1]*u+c.ay[2]*v};
  }
  function circlesFromHough(cv, gray, w, h) {
    const src=cv.matFromArray(h,w,cv.CV_8UC1,Array.from(gray));
    const blurred=new cv.Mat(), circles=new cv.Mat();
    try{
      cv.GaussianBlur(src,blurred,new cv.Size(3,3),0,0,cv.BORDER_DEFAULT);
      cv.HoughCircles(blurred,circles,cv.HOUGH_GRADIENT,1,20,100,14,8,14);
      const out=[];
      for(let i=0;i<circles.cols;i++){
        const x=circles.data32F[i*3],y=circles.data32F[i*3+1],r=circles.data32F[i*3+2];
        if(r>=8&&r<=13) out.push({x,y,r});
      }
      return out;
    } finally {src.delete();blurred.delete();circles.delete();}
  }
  function estimateSkew(cv, mat, blue) {
    const w=mat.cols,h=mat.rows, samples=[];
    for(let x=Math.round(w*.06);x<=w*.94;x+=Math.max(1,Math.round(w*.02))){
      let found=-1;
      for(let y=Math.round(h*.02);y<=Math.round(h*.15);y++){
        let good=true;
        for(let k=0;k<3;k++){
          const i=y*w+x+k;
          if(i>=blue.length || !(blue[i]-mat.data[i]>40 && blue[i]>120)){good=false;break;}
        }
        if(good){found=y;break;}
      }
      if(found>=0) samples.push({x,y:found});
    }
    const slopes=[];
    for(let i=0;i<samples.length;i++) for(let j=i+1;j<samples.length;j++){
      const dx=samples[j].x-samples[i].x;
      if(dx) slopes.push((samples[j].y-samples[i].y)/dx);
    }
    return Math.atan(median(slopes));
  }
  function estimateThreshold(values) {
    const a=values.filter(Number.isFinite).sort((x,y)=>x-y);
    let best=-1,mid=58;
    for(let i=1;i<a.length;i++){
      const gap=a[i]-a[i-1], m=(a[i]+a[i-1])/2;
      if(m>=25&&m<=110&&gap>best){best=gap;mid=m;}
    }
    return best<20?58:clamp(mid,45,72);
  }
  function readSheet(cv, input) {
    cvReady(cv);
    if(!input||!input.data||!input.width||!input.height) throw new Error("Data gambar tidak valid.");
    const src=cv.matFromImageData({data:input.data,width:input.width,height:input.height});
    let resized=null, rotated=null;
    try{
      const scale=TARGET_W/src.cols, targetH=Math.max(1,Math.round(src.rows*scale));
      resized=new cv.Mat();
      cv.resize(src,resized,new cv.Size(TARGET_W,targetH),0,0,cv.INTER_AREA);
      const initial=makeGrayAndBlue(resized);
      const skew=estimateSkew(cv,resized,initial.blue);
      let work=resized;
      if(Math.abs(skew)>=0.05*Math.PI/180){
        rotated=new cv.Mat();
        const center=new cv.Point(resized.cols/2,resized.rows/2);
        const M=cv.getRotationMatrix2D(center,skew*180/Math.PI,1);
        cv.warpAffine(resized,rotated,M,new cv.Size(resized.cols,resized.rows),cv.INTER_LINEAR,cv.BORDER_CONSTANT,new cv.Scalar(255,255,255,255));
        M.delete(); work=rotated;
      }
      const {gray,blue}=makeGrayAndBlue(work), w=work.cols,h=work.rows;
      const circles=circlesFromHough(cv,gray,w,h);
      const answerCircles=circles.filter(c=>c.y>=h*.745&&c.y<=h*.93);
      const xGroups=groupsByGap(answerCircles,"x",10).filter(g=>g.length>=6);
      const blocks=[];
      for(const g of xGroups){
        if(!blocks.length||median(g.map(c=>c.x))-median(blocks[blocks.length-1].map(c=>c.x))>100) blocks.push(g);
        else blocks[blocks.length-1]=blocks[blocks.length-1].concat(g);
      }
      const columnGroups=blocks.map(b=>groupsByGap(b,"x",10));
      if(columnGroups.length!==5||columnGroups.some(g=>g.length!==5))
        throw new Error("Kisi jawaban tidak ditemukan atau tidak sesuai (harus 5 blok × 5 kolom). Pindai ulang LJK secara rata, seluruh halaman terlihat, dan resolusi 200 dpi.");
      const answers=[], thresholdValues=[];
      for(let bi=0;bi<5;bi++){
        if(bi===4) break; // Blok kelima adalah area cadangan/identitas pada beberapa variasi lembar.
        const cols=columnGroups[bi];
        const rowSets=cols.map(col=>groupsByGap(col,"y",8).map(g=>({y:median(g.map(c=>c.y)),items:g})));
        const allYs=rowSets.flat().map(r=>r.y).sort((a,b)=>a-b);
        const rowClusters=groupsByGap(allYs.map(y=>({y})),"y",8).filter(g=>new Set(rowSets.map(rs=>rs.some(r=>Math.abs(r.y-g[0].y)<=8)?1:0)).size>0);
        const centers=[];
        for(const y of allYs) if(!centers.length||y-centers[centers.length-1]>8) centers.push(y);
        const validRows=centers.filter(y=>rowSets.filter(rs=>rs.some(r=>Math.abs(r.y-y)<=8)).length>=4);
        if(validRows.length<10) throw new Error("Baris jawaban tidak terbaca lengkap. Pindai ulang LJK secara rata, seluruh halaman terlihat, dan resolusi 200 dpi.");
        const top=validRows[0], adjacent=[];
        for(let i=1;i<validRows.length;i++) adjacent.push(validRows[i]-validRows[i-1]);
        const normalGap=median(adjacent.filter(d=>d>8&&d<median(adjacent)*1.5));
        if(!normalGap) throw new Error("Jarak baris jawaban tidak dapat dihitung. Pindai ulang LJK secara rata, seluruh halaman terlihat, dan resolusi 200 dpi.");
        // Tandai celah kosong di antara baris 5 dan 6 sebagai satu slot.
        const rowSlots=[0];
        for(let i=1;i<validRows.length;i++)
          rowSlots[i]=rowSlots[i-1]+(validRows[i]-validRows[i-1]>normalGap*1.5?2:1);
        let numerator=0,denominator=0;
        validRows.forEach((y,i)=>{const slot=rowSlots[i],d=y-top;numerator+=slot*d;denominator+=slot*slot;});
        const rowStep=denominator?numerator/denominator:normalGap;
        const slotForY=y=>{
          let best=0,dist=Infinity;
          validRows.forEach((row,i)=>{const d=Math.abs(row-y);if(d<dist){dist=d;best=rowSlots[i];}});
          return best;
        };
        const points=[];
        cols.forEach((col,u)=>{
          const colRows=groupsByGap(col,"y",8);
          colRows.forEach(r=>{
            const y=median(r.map(c=>c.y)), slot=slotForY(y);
            if(slot>=0&&slot<=10) points.push({x:median(r.map(c=>c.x)),y,u,v:slot});
          });
        });
        const coeff=fitAffine(points,3,9);
        if(!coeff) throw new Error("Kisi jawaban gagal dipetakan. Pindai ulang LJK secara rata, seluruh halaman terlihat, dan resolusi 200 dpi.");
        const cellRows=[];
        for(let qrow=0;qrow<10;qrow++) cellRows.push(qrow<5?qrow:qrow+1);
        for(let v=0;v<10;v++){
          const slot=cellRows[v];
          for(let u=0;u<5;u++){
            const p=latticePoint(coeff,u,slot), ink=sampleDisk(blue,w,h,p.x,p.y,6);
            thresholdValues.push(ink);
            answers.push({question:bi*10+v+1,option:u,ink,x:p.x,y:p.y});
          }
        }
      }

      // Nama: 20 kolom × 26 huruf, menggunakan lingkaran yang terdeteksi.
      const nameCircles=circles.filter(c=>c.x>=w*.03&&c.x<=w*.52&&c.y>=h*.29&&c.y<=h*.70);
      const nameX=groupsByGap(nameCircles,"x",10).filter(g=>g.length>=6);
      const nameCols=nameX.slice(0,20);
      if(nameCols.length!==20) throw new Error("Kolom nama tidak terbaca lengkap. Pastikan seluruh lembar masuk dalam foto dan pindai pada 200 dpi.");
      const nameYs=nameCols.flatMap(g=>groupsByGap(g,"y",8).map(r=>median(r.map(c=>c.y))));
      const uniqueY=[];
      for(const y of nameYs.sort((a,b)=>a-b)) if(!uniqueY.length||y-uniqueY[uniqueY.length-1]>8) uniqueY.push(y);
      const dy=median(uniqueY.slice(1).map((y,i)=>y-uniqueY[i]).filter(d=>d>=20&&d<=35));
      const dx=median(nameCols.slice(1).map((g,i)=>median(g.map(c=>c.x))-median(nameCols[i].map(c=>c.x))).filter(d=>d>=22&&d<=34));
      if(!dx||!dy) throw new Error("Jarak kolom/huruf nama tidak dapat dipetakan. Pindai ulang pada 200 dpi.");
      const namePoints=[];
      nameCols.forEach((g,u)=>groupsByGap(g,"y",8).forEach(r=>{
        const y=median(r.map(c=>c.y)), v=Math.round((y-h*.306)/dy);
        if(v>=0&&v<26) namePoints.push({x:median(r.map(c=>c.x)),y,u,v});
      }));
      const nameCoeff=fitAffine(namePoints,3,7);
      if(!nameCoeff) throw new Error("Kisi nama tidak dapat dipetakan. Pindai ulang pada 200 dpi.");
      const names=[], nameFlags=[];
      for(let u=0;u<20;u++){
        const vals=[];
        for(let v=0;v<26;v++){
          const p=latticePoint(nameCoeff,u,v),ink=sampleDisk(blue,w,h,p.x,p.y,4);
          thresholdValues.push(ink); vals.push({v,ink,x:p.x,y:p.y});
        }
        names.push(vals);
      }

      // Kelas: tiga kelompok pilihan dengan label tetap.
      const classCircles=circles.filter(c=>c.x>=w*.84&&c.x<=w*.99&&c.y>=h*.33&&c.y<=h*.48);
      const classGroups=groupsByGap(classCircles,"x",8);
      const classLabels=[["X","XI","XII"],["TKR","TJKT","TSM","HTL","ACP"],["1","2","3","4"]];
      if(classGroups.length!==3) throw new Error("Pilihan kelas tidak terbaca sesuai format (harus 3 kelompok). Periksa posisi foto dan pindai ulang pada 200 dpi.");
      const classVals=[];
      classGroups.forEach((g,gi)=>{
        const sorted=g.slice().sort((a,b)=>a.y-b.y);
        const count=classLabels[gi].length;
        for(let v=0;v<count;v++){
          const p=sorted[v]||{x:median(g.map(c=>c.x)),y:0};
          const ink=sampleDisk(blue,w,h,p.x,p.y,4);
          thresholdValues.push(ink); classVals.push({group:gi,index:v,ink,x:p.x,y:p.y,label:classLabels[gi][v]});
        }
      });
      const thr=estimateThreshold(thresholdValues);
      const answerFlags=[], answerChars=Array(40).fill(" "), marks={answers:[],names:[],kelas:[]};
      for(let q=0;q<40;q++){
        const opts=answers.filter(a=>a.question===q+1).sort((a,b)=>a.option-b.option);
        const filled=opts.filter(a=>a.ink>thr);
        if(filled.length){answerChars[q]="ABCDE"[filled[0].option];marks.answers.push({x:filled[0].x,y:filled[0].y});}
        if(filled.length>1) answerFlags.push(q+1);
      }
      let name="";
      for(let u=0;u<20;u++){
        const vals=names[u].slice().sort((a,b)=>b.ink-a.ink), filled=vals.filter(a=>a.ink>thr);
        if(filled.length){const pick=filled[0];name+="ABCDEFGHIJKLMNOPQRSTUVWXYZ"[pick.v];marks.names.push({x:pick.x,y:pick.y});}
        else name+=" ";
        if(filled.length>1) nameFlags.push(u+1);
      }
      const kelasParts=[];
      for(let gi=0;gi<3;gi++){
        const vals=classVals.filter(v=>v.group===gi).sort((a,b)=>a.index-b.index), filled=vals.filter(v=>v.ink>thr);
        if(filled.length){kelasParts.push(filled[0].label);marks.kelas.push({x:filled[0].x,y:filled[0].y});}
      }
      return {
        nama:name.trim().replace(/\s+/g," "),
        kelas:kelasParts.join(" "),
        jawaban:answerChars.join(""),
        flags:{jawaban:answerFlags,nama:nameFlags},
        warnings:[],
        marks,
        debug:{thr,skew:skew*180/Math.PI}
      };
    } finally {
      src.delete(); if(resized)resized.delete(); if(rotated)rotated.delete();
    }
  }
  return {readSheet, estimateThreshold, sampleDisk};
});
