
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const MAX_BYTES = 10 * 1024 * 1024;
  const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PR = 0.8;

  /**
   * Contrato de analyzeBill(file):
   * file: File JPEG recortado, sem metadados originais e confirmado pelo usuário.
   * Retorno:
   * {
   *   distribuidora: string | null,
   *   mesReferencia: string | null, // YYYY-MM
   *   consumoKwh: number | null,    // > 0
   *   valorTotal: number | null,    // BRL
   *   tarifaKwh: number | null,     // BRL/kWh
   *   source: "ocr" | "demo"
   * }
   * Integração AI Tech:
   * window.RenewHubBillExtractor = async (file, {signal, onProgress}) => contrato
   * onProgress("uploading" | "processing", percentual opcional 0..100)
   * Ou definir BILL_ENDPOINT para POST multipart/form-data, campo "image".
   */
  const BILL_ENDPOINT = null;

  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new DOMException('Cancelado', 'AbortError'));
      const onAbort = () => { clearTimeout(timer); reject(new DOMException('Cancelado', 'AbortError')); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
      signal?.addEventListener('abort', onAbort, {once:true});
    });
  }

  function uploadBill(file, signal, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const body = new FormData();
      body.append('image', file, 'conta-recorte.jpg');
      xhr.open('POST', BILL_ENDPOINT);
      xhr.timeout = 30000;
      const abort = () => xhr.abort();
      const done = fn => value => { signal.removeEventListener('abort', abort); fn(value); };
      const ok = done(resolve), fail = done(reject);
      signal.addEventListener('abort', abort, {once:true});
      xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress('uploading', Math.round(e.loaded / e.total * 100)); };
      xhr.upload.onload = () => onProgress('processing');
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) return fail(new Error('Não foi possível ler a conta (erro ' + xhr.status + '). Tente novamente.'));
        try { ok(JSON.parse(xhr.responseText)); }
        catch { fail(new Error('O serviço retornou uma resposta inválida. Tente novamente.')); }
      };
      xhr.onerror = () => fail(new Error('Falha de conexão ao enviar a imagem. Tente novamente.'));
      xhr.ontimeout = () => fail(new Error('A leitura demorou demais. Tente novamente.'));
      xhr.onabort = () => fail(new DOMException('Cancelado', 'AbortError'));
      if (signal.aborted) return fail(new DOMException('Cancelado', 'AbortError'));
      onProgress('uploading', 0);
      xhr.send(body);
    });
  }

  function hasRealExtractor() {
    return typeof window.RenewHubBillExtractor === 'function' || Boolean(BILL_ENDPOINT);
  }

  async function analyzeBill(file, options = {}) {
    const controller = options.signal ? null : new AbortController();
    const signal = options.signal || controller.signal;
    const onProgress = options.onProgress || (() => {});
    let result;
    if (typeof window.RenewHubBillExtractor === 'function') {
      onProgress('uploading', 0);
      result = await window.RenewHubBillExtractor(file, {signal, onProgress});
    } else if (BILL_ENDPOINT) {
      result = await uploadBill(file, signal, onProgress);
    } else {
      for (const p of [25, 60, 100]) { onProgress('uploading', p); await delay(220, signal); }
      onProgress('processing');
      await delay(650, signal);
      const now = new Date();
      result = {
        distribuidora:'CEMIG-D',
        mesReferencia:now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'),
        consumoKwh:350, valorTotal:322, tarifaKwh:0.92, source:'demo'
      };
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new Error('O serviço retornou dados inválidos. Tente outra foto.');
    }
    const nullableNumber = (v, name, allowZero = false) => {
      if (v === null || v === undefined) return null;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || (!allowZero && v === 0)) {
        throw new Error('Não foi possível interpretar ' + name + '. Tente uma foto mais nítida.');
      }
      return v;
    };
    const month = result.mesReferencia ?? null;
    if (month !== null && (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
      throw new Error('Não foi possível interpretar o período da conta.');
    }
    if (result.distribuidora != null && typeof result.distribuidora !== 'string') {
      throw new Error('Não foi possível interpretar a distribuidora.');
    }
    if (!['ocr','demo'].includes(result.source)) throw new Error('O serviço não informou a origem dos dados.');
    return {
      distribuidora:result.distribuidora || '',
      mesReferencia:month || '',
      consumoKwh:nullableNumber(result.consumoKwh, 'o consumo'),
      valorTotal:nullableNumber(result.valorTotal, 'o valor', true),
      tarifaKwh:nullableNumber(result.tarifaKwh, 'a tarifa'),
      source:result.source
    };
  }
  window.analyzeBill = analyzeBill;

  const flow = $('bill-flow'), drop = $('bill-drop');
  const fileInput = $('bill-file'), camera = $('bill-camera');
  const preview = $('bill-preview'), stage = $('bill-crop-stage'), cropEl = $('bill-crop');
  let file = null, cropped = null, originalURL = null, finalURL = null;
  let state = 'idle', version = 0, controller = null;
  let crop = {x:.1,y:.35,w:.8,h:.3}, drag = null;
  let customPower = false, tariffs = null, tariffLoading = null;
  const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
  const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const number = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
  const tariffFmt = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:4});
  const busy = () => state === 'uploading' || state === 'processing';

  function updateDemo() {
    const real = hasRealExtractor();
    $('bill-demo').hidden = real;
    $('bill-analyze').textContent = real ? 'Confirmar e analisar recorte' : 'Confirmar e ver demonstração';
  }

  function setState(next, message) {
    state = next;
    flow.dataset.state = next;
    flow.setAttribute('aria-busy', String(busy()));
    if (message !== undefined) $('bill-status').textContent = message;
    $('bill-result').hidden = next !== 'result';
    $('bill-progress-wrap').hidden = !busy();
    $('bill-cancel').hidden = !busy();
    $('bill-analyze').hidden = !cropped || busy() || next === 'result';
    $('bill-analyze').disabled = !cropped || !$('bill-confirm').checked || busy();
    if (next !== 'error') { $('bill-error').hidden = true; $('bill-error').textContent = ''; }
    const steps = ['idle','uploading','processing','result'];
    document.querySelectorAll('[data-step]').forEach(el => {
      const active = el.dataset.step === next;
      if (active) el.setAttribute('aria-current','step'); else el.removeAttribute('aria-current');
      el.classList.toggle('is-done', steps.indexOf(next) > steps.indexOf(el.dataset.step));
    });
    for (const id of ['bill-make-crop','bill-recrop','bill-confirm']) $(id).disabled = busy();
    document.querySelectorAll('#bill-crop-step input').forEach(el => el.disabled = busy());
  }

  function showError(message) {
    setState('error','Não foi possível continuar.');
    $('bill-error').textContent = message;
    $('bill-error').hidden = false;
  }

  function clearFinal() {
    cropped = null;
    if (finalURL) URL.revokeObjectURL(finalURL);
    finalURL = null;
    $('bill-final-preview').removeAttribute('src');
    $('bill-confirm').checked = false;
    $('bill-final').hidden = true;
  }

  function reset() {
    version++;
    controller?.abort();
    controller = null;
    drag = null;
    file = null;
    clearFinal();
    if (originalURL) URL.revokeObjectURL(originalURL);
    originalURL = null;
    preview.removeAttribute('src');
    fileInput.value = ''; camera.value = '';
    $('bill-preview-wrap').hidden = true;
    drop.hidden = false;
    customPower = false;
    $('bill-form').reset();
    clearValidation();
    setState('idle','Nenhuma foto selecionada.');
  }

  function validType(f) {
    if (f.type) return TYPES.includes(f.type.toLowerCase());
    return /\.(jpe?g|png|webp)$/i.test(f.name);
  }

  async function selectFiles(list) {
    if (!list || !list.length) return;
    const files = Array.from(list);
    fileInput.value = ''; camera.value = '';
    reset();
    if (files.length !== 1) return showError('Selecione apenas uma foto por vez.');
    const f = files[0];
    if (!validType(f)) return showError('Tipo de arquivo não aceito. Envie uma imagem JPG, PNG ou WEBP.');
    if (f.size === 0) return showError('O arquivo está vazio. Escolha outra foto.');
    if (f.size > MAX_BYTES) return showError('A foto excede o limite de 10 MB. Escolha uma imagem menor ou comprima a foto.');
    const current = version;
    $('bill-status').textContent = 'Abrindo foto neste dispositivo…';
    const url = URL.createObjectURL(f);
    const img = new Image();
    try {
      img.src = url;
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight) throw new Error('Imagem inválida');
    } catch {
      URL.revokeObjectURL(url);
      if (current === version) showError('Não foi possível abrir esta imagem. Ela pode estar corrompida; escolha outra foto.');
      return;
    }
    if (current !== version) { URL.revokeObjectURL(url); return; }
    file = f;
    originalURL = url;
    preview.src = url;
    $('bill-file-name').textContent = f.name;
    $('bill-file-size').textContent = (f.size/1024 < 1024 ? Math.max(1,Math.round(f.size/1024)) + ' KB' : (f.size/1024/1024).toFixed(1).replace('.',',') + ' MB') + ' · imagem local';
    drop.hidden = true;
    $('bill-preview-wrap').hidden = false;
    $('bill-crop-step').hidden = false;
    crop = {x:.1,y:.35,w:.8,h:.3};
    renderCrop();
    setState('idle','Foto selecionada. Recorte somente a área necessária antes de continuar.');
    $('bill-crop-title').focus();
  }

  function renderCrop() {
    Object.assign(cropEl.style,{
      left:crop.x*100+'%',top:crop.y*100+'%',width:crop.w*100+'%',height:crop.h*100+'%'
    });
    $('crop-x').max = String(Math.floor((1-crop.w)*100 + 1e-6));
    $('crop-y').max = String(Math.floor((1-crop.h)*100 + 1e-6));
    $('crop-w').max = String(Math.floor((1-crop.x)*100 + 1e-6));
    $('crop-h').max = String(Math.floor((1-crop.y)*100 + 1e-6));
    $('crop-x').value = String(Math.round(crop.x*100));
    $('crop-y').value = String(Math.round(crop.y*100));
    $('crop-w').value = String(Math.round(crop.w*100));
    $('crop-h').value = String(Math.round(crop.h*100));
    $('bill-crop-size').textContent = 'Recorte: ' + Math.round(crop.w*100) + '% da largura e ' + Math.round(crop.h*100) + '% da altura. Início em ' + Math.round(crop.x*100) + '% na horizontal e ' + Math.round(crop.y*100) + '% na vertical.';
  }

  function point(e) {
    const r = stage.getBoundingClientRect();
    return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};
  }
  function rectangle(a,b) {
    return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};
  }
  stage.addEventListener('pointerdown', e => {
    if (!file || busy() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const p = point(e), handle = e.target.closest('[data-handle]')?.dataset.handle;
    let anchor = p;
    if (handle) anchor = {x:handle.includes('w') ? crop.x+crop.w : crop.x,y:handle.includes('n') ? crop.y+crop.h : crop.y};
    drag = {id:e.pointerId,start:p,initial:{...crop},mode:handle ? 'resize' : cropEl.contains(e.target) ? 'move' : 'draw',anchor};
    stage.setPointerCapture(e.pointerId);
    cropEl.focus({preventScroll:true});
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const p=point(e);
    if (drag.mode === 'move') {
      crop.x=clamp(drag.initial.x+p.x-drag.start.x,0,1-crop.w);
      crop.y=clamp(drag.initial.y+p.y-drag.start.y,0,1-crop.h);
    } else {
      const next=rectangle(drag.anchor,p);
      if (next.w >= .05 && next.h >= .05) crop=next;
    }
    renderCrop();
  });
  const endDrag = e => { if (drag && drag.id === e.pointerId) drag=null; };
  stage.addEventListener('pointerup',endDrag);
  stage.addEventListener('pointercancel',endDrag);
  stage.addEventListener('lostpointercapture',endDrag);

  cropEl.addEventListener('keydown',e => {
    if (busy()) return;
    const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const d=dirs[e.key]; if(!d)return;
    e.preventDefault();
    const step=.02;
    if(e.shiftKey){
      crop.w=clamp(crop.w+d[0]*step,.05,1-crop.x);
      crop.h=clamp(crop.h+d[1]*step,.05,1-crop.y);
    }else{
      crop.x=clamp(crop.x+d[0]*step,0,1-crop.w);
      crop.y=clamp(crop.y+d[1]*step,0,1-crop.h);
    }
    renderCrop();
  });
  ['x','y','w','h'].forEach(k => {
    $('crop-'+k).addEventListener('input',e => {
      const v=Number(e.target.value)/100;
      if(k==='x')crop.x=clamp(v,0,1-crop.w);
      if(k==='y')crop.y=clamp(v,0,1-crop.h);
      if(k==='w')crop.w=clamp(v,.05,1-crop.x);
      if(k==='h')crop.h=clamp(v,.05,1-crop.y);
      renderCrop();
    });
  });

  $('bill-make-crop').addEventListener('click',async () => {
    if(!file || busy())return;
    const current=++version;
    $('bill-make-crop').disabled=true;
    try {
      await preview.decode();
      const sx=crop.x*preview.naturalWidth, sy=crop.y*preview.naturalHeight;
      const sw=crop.w*preview.naturalWidth, sh=crop.h*preview.naturalHeight;
      const scale=Math.min(1,2000/Math.max(sw,sh));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(sw*scale));
      canvas.height=Math.max(1,Math.round(sh*scale));
      const ctx=canvas.getContext('2d');
      if(!ctx)throw new Error('Canvas indisponível');
      ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(preview,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
      if(current!==version)return;
      if(!blob)throw new Error('Falha ao gerar imagem');
      if(blob.size>MAX_BYTES)throw new Error('Recorte muito grande');
      clearFinal();
      cropped=new File([blob],'conta-recorte.jpg',{type:'image/jpeg'});
      finalURL=URL.createObjectURL(cropped);
      $('bill-final-preview').src=finalURL;
      await $('bill-final-preview').decode();
      if(current!==version)return;
      $('bill-final-size').textContent=canvas.width+' × '+canvas.height+' px · JPEG · '+Math.max(1,Math.round(cropped.size/1024))+' KB';
      $('bill-crop-step').hidden=true;
      $('bill-final').hidden=false;
      updateDemo();
      setState('idle','Confira a imagem final e confirme que ela não contém dados pessoais.');
      $('bill-final-title').focus();
    } catch {
      if(current===version){clearFinal();showError('Não foi possível gerar o recorte. Ajuste a área ou escolha outra foto.');}
    } finally {
      if(current===version)$('bill-make-crop').disabled=false;
    }
  });

  $('bill-recrop').addEventListener('click',() => {
    version++; controller?.abort(); controller=null;
    clearFinal();
    $('bill-crop-step').hidden=false;
    $('bill-make-crop').disabled=false;
    setState('idle','Ajuste o recorte e gere uma nova prévia final.');
    renderCrop(); cropEl.focus();
  });
  $('bill-confirm').addEventListener('change',() => {
    $('bill-analyze').disabled=!cropped || !$('bill-confirm').checked || busy();
  });

  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const aliases={cemig:'cemigd',copel:'copeldis',light:'lightsesa',enelsp:'eletropaulo',enelsaopaulo:'eletropaulo',cpfl:'cpflpaulista',neoenergiapernambuco:'neoenergiape'};
  

  // TODO de integração: data/brazil-energy.js é a mesma fonte do painel ANEEL
  // da branch resources/catalog-and-brazil-data; manter uma única cópia ao integrar.
  function loadTariffs() {
    if(tariffLoading)return tariffLoading;
    tariffLoading=new Promise(resolve=>{
      const finish=()=>{tariffs=window.RenewHubBrazilData||null;fillDistributors();resolve(tariffs);};
      if(window.RenewHubBrazilData)return finish();
      const s=document.createElement('script');
      s.src='data/brazil-energy.js';
      s.onload=finish;
      s.onerror=()=>{s.remove();finish();};
      document.head.appendChild(s);
    });
    return tariffLoading;
  }
  function fillDistributors(){
    const list=$('bill-distributors');list.replaceChildren();
    (tariffs?.aneel?.tariffs||[]).filter(t=>t.distributor!=='Não Informado').forEach(t=>{
      const o=document.createElement('option');o.value=t.distributor;list.appendChild(o);
    });
  }
  function findTariff(name){
    const n=normalize(name);
    if(!n || n===normalize('Não Informado'))return null;
    const target=aliases[n]||n;
    const t=(tariffs?.aneel?.tariffs||[]).find(item=>normalize(item.distributor)===target);
    if(!t || !Number.isFinite(t.brlPerKwh) || t.brlPerKwh<=0)return null;
    const today=new Date().toISOString().slice(0,10);
    if((t.end && t.end<today)||(t.start && t.start>today))return null;
    return t;
  }

  function numeric(id){
    const v=$(id).value.trim();
    return v===''?NaN:Number(v);
  }
  function clearValidation(){
    $('bill-validation').hidden=true;$('bill-validation').textContent='';
    document.querySelectorAll('#bill-form [aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
  }
  function autoPower(){
    const c=numeric('bill-consumo'),sun=numeric('bill-sun');
    if(!customPower && c>0 && sun>0){
      $('bill-power').value=String(Math.max(.1,Math.ceil(c/(30*sun*PR)*100)/100));
    }
  }

  function calculate(){
    clearValidation();
    const source=document.querySelector('input[name="tariff-source"]:checked').value;
    const manual=source==='manual';
    $('bill-manual-wrap').hidden=!manual;
    $('bill-manual').disabled=!manual;
    $('bill-manual').required=manual;
    let bad=null;
    document.querySelectorAll('#bill-form input:not([type="range"]):not([type="radio"])').forEach(el=>{
      if(!el.disabled && !el.checkValidity()){
        el.setAttribute('aria-invalid','true');
        if(!bad)bad=el;
      }
    });
    const c=numeric('bill-consumo'),power=numeric('bill-power'),sun=numeric('bill-sun'),capex=numeric('bill-capex');
    const aneel=findTariff($('bill-distribuidora').value);
    let tariff=NaN;
    if(source==='manual'){
      tariff=numeric('bill-manual');
      $('bill-tariff-note').textContent='Usando a tarifa manual escolhida por você.';
    }else if(source==='bill'){
      tariff=numeric('bill-tarifa');
      $('bill-tariff-note').textContent='Usando a tarifa informada nos dados da conta.';
    }else if(aneel){
      tariff=aneel.brlPerKwh;
      $('bill-tariff-note').textContent='ANEEL · '+aneel.distributor+' · '+tariffFmt.format(tariff)+'/kWh · vigência até '+aneel.end.split('-').reverse().join('/')+'. TE + TUSD, sem impostos, bandeiras ou custos fixos.';
    }else{
      tariff=numeric('bill-tarifa');
      $('bill-tariff-note').textContent=(tariffs?'Tarifa ANEEL vigente não encontrada para esta distribuidora.':'Dados da ANEEL indisponíveis.')+' Usando a tarifa da conta, se disponível. Você pode selecionar outra fonte.';
    }
    $('bill-tariff-link').hidden=source!=='aneel';
    if(bad || !Number.isFinite(tariff) || tariff<=0){
      $('bill-estimate-body').hidden=true;
      $('bill-validation').hidden=false;
      $('bill-validation').textContent=bad ?
        'Confira o campo “'+bad.closest('label').childNodes[0].textContent.trim()+'” e informe um valor válido.' :
        'Tarifa indisponível. Informe a tarifa da conta ou escolha uma tarifa manual.';
      if(bad?.closest('details'))bad.closest('details').open=true;
      return;
    }
    const generation=power*sun*30*PR;
    const monthly=Math.min(c,generation)*tariff;
    const annual=monthly*12,cost=power*capex;
    $('bill-estimate-body').hidden=false;
    $('bill-out-consumption').textContent=number.format(c)+' kWh';
    $('bill-out-generation').textContent=number.format(generation)+' kWh';
    const max=Math.max(c,generation);
    $('bill-bar-consumption').style.width=(c/max*100)+'%';
    $('bill-bar-generation').style.width=(generation/max*100)+'%';
    $('bill-out-monthly').textContent=money.format(monthly);
    $('bill-out-annual').textContent=money.format(annual);
    $('bill-out-payback').textContent=annual>0?number.format(cost/annual)+' anos':'Não se aplica';
    $('bill-out-power').textContent=number.format(power)+' kWp';
    $('bill-out-cost').textContent=money.format(cost);
    $('bill-out-tariff').textContent=tariffFmt.format(tariff)+'/kWh';
    const range=$('bill-power-range');
    range.max=String(Math.max(10,Math.ceil(power*2),Number(range.dataset.max||0)));
    range.value=String(power);
    range.setAttribute('aria-valuetext',number.format(power)+' kWp');
  }

  $('bill-form').addEventListener('submit',e=>{e.preventDefault();calculate();});
  $('bill-form').addEventListener('input',e=>{
    if(e.target.id==='bill-power')customPower=true;
    if(e.target.id==='bill-power-range'){customPower=true;$('bill-power').value=e.target.value;}
    if(['bill-consumo','bill-sun'].includes(e.target.id))autoPower();
    calculate();
  });
  $('bill-form').addEventListener('change',calculate);
  $('bill-auto-power').addEventListener('click',()=>{customPower=false;autoPower();calculate();});

  $('bill-analyze').addEventListener('click',async ()=>{
    if(!cropped || !$('bill-confirm').checked || busy())return;
    const current=++version;
    controller=new AbortController();
    const signal=controller.signal;
    updateDemo();
    const demo=!hasRealExtractor();
    const onProgress=(phase,percent)=>{
      if(current!==version)return;
      if(phase!=='uploading' && phase!=='processing')return;
      const message=phase==='uploading' ?
        (demo?'Preparando demonstração… a foto permanece neste dispositivo.':'Enviando recorte…') :
        (demo?'Gerando resultado de demonstração…':'Lendo os dados da conta…');
      if(state!==phase || $('bill-status').textContent!==message)setState(phase,message);
      if(typeof percent==='number') $('bill-progress').value=clamp(percent,0,100);
      else $('bill-progress').removeAttribute('value');
    };
    onProgress('uploading',0);
    try{
      const [data]=await Promise.all([analyzeBill(cropped,{signal,onProgress}),loadTariffs()]);
      if(current!==version)return;
      $('bill-form').reset();
      $('bill-power-range').removeAttribute('data-max');
      customPower=false;
      $('bill-distribuidora').value=data.distribuidora;
      $('bill-mes').value=data.mesReferencia;
      $('bill-consumo').value=data.consumoKwh ?? '';
      $('bill-valor').value=data.valorTotal ?? '';
      $('bill-tarifa').value=data.tarifaKwh ?? '';
      $('bill-result-demo').hidden=data.source!=='demo';
      autoPower();
      calculate();
      setState('result',data.source==='demo'?'Demonstração concluída. Confira e edite os dados fictícios.':'Leitura concluída. Confira os dados extraídos.');
      $('bill-result-title').focus();
    }catch(err){
      if(current!==version)return;
      if(err.name==='AbortError')setState('idle','Análise cancelada.');
      else showError(err.message || 'Erro ao analisar a imagem. Tente novamente.');
    }finally{
      if(current===version)controller=null;
    }
  });

  $('bill-cancel').addEventListener('click',()=>{
    version++;controller?.abort();controller=null;
    setState('idle','Análise cancelada. Você pode tentar novamente.');
    $('bill-analyze').focus();
  });
  $('bill-choose').addEventListener('click',()=>fileInput.click());
  $('bill-swap').addEventListener('click',()=>fileInput.click());
  $('bill-remove').addEventListener('click',()=>{reset();$('bill-choose').focus();});
  fileInput.addEventListener('change',()=>selectFiles(fileInput.files));
  camera.addEventListener('change',()=>selectFiles(camera.files));

  let depth=0;
  drop.addEventListener('dragenter',e=>{e.preventDefault();depth++;drop.classList.add('is-dragging');});
  drop.addEventListener('dragover',e=>{e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';});
  drop.addEventListener('dragleave',e=>{e.preventDefault();depth=Math.max(0,depth-1);if(!depth)drop.classList.remove('is-dragging');});
  drop.addEventListener('drop',e=>{e.preventDefault();depth=0;drop.classList.remove('is-dragging');selectFiles(e.dataTransfer?.files);});
  window.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
  window.addEventListener('drop',e=>{
    if(e.defaultPrevented)return;
    if(e.dataTransfer?.files?.length){e.preventDefault();selectFiles(e.dataTransfer.files);}
  });

  const toggle=document.querySelector('.nav-toggle'),nav=$('primary-nav');
  toggle.addEventListener('click',()=>{
    const open=nav.classList.toggle('is-open');toggle.setAttribute('aria-expanded',String(open));
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && nav.classList.contains('is-open')){
      nav.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');toggle.focus();
    }
  });
  window.addEventListener('pagehide',e=>{
    if(!e.persisted){controller?.abort();if(originalURL)URL.revokeObjectURL(originalURL);if(finalURL)URL.revokeObjectURL(finalURL);}
  });
  updateDemo();
  setState('idle');
})();
