// RenewHub — OCR local de conta de energia. Este módulo não envia imagens.
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RenewHubBillOCR = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
  const MONTHS = { jan:1, fev:2, mar:3, abr:4, mai:5, jun:6, jul:7, ago:8, set:9, out:10, nov:11, dez:12 };
  const UFS = 'AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const round = (n, d = 2) => Number(n.toFixed(d));
  const NUM = '(\\d+(?:[.,]\\d+)*)';

  function parseNumber(value) {
    if (value == null) return null;
    let s = String(value).trim();
    if (!/^\d[\d.,]*$/.test(s)) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function detectDistributor(text, uf) {
    const t = norm(text);
    const rules = [
      ['CPFL Santa Cruz', /\bcpfl\s*[- ]?\s*santa cruz\b/],
      ['CPFL-PIRATINING', /\bcpfl\s*[- ]?\s*piratining/],
      ['CPFL-PAULISTA', /\bcpfl\s*[- ]?\s*paulista\b/],
      ['COELBA', /\bcoelba\b|companhia de eletricidade do estado da bahia/],
      ['Neoenergia PE', /\bcelpe\b|neoenergia\s*(pernambuco|pe)\b/],
      ['COSERN', /\bcosern\b|companhia energetica do rio grande do norte/],
      ['ELEKTRO', /\belektro\b/],
      ['Neoenergia Brasília', /neoenergia\s*(brasilia|distrital)/],
      ['CEMIG-D', /\bcemig\b/],
      ['LIGHT SESA', /\blight\b/],
      ['COPEL-DIS', /\bcopel\b/]
    ];
    for (const [name, re] of rules) if (re.test(t)) return name;
    if (/\bequatorial\b/.test(t)) return ['AL','GO','MA','PA','PI'].includes(uf) ? 'EQUATORIAL ' + uf : 'Equatorial';
    if (/\benel\b/.test(t)) {
      if (/\benel\s*(ce|ceara)\b/.test(t) || uf === 'CE') return 'ENEL CE';
      if (/\benel\s*rj\b/.test(t) || uf === 'RJ') return 'ENEL RJ';
      return 'Enel';
    }
    if (/\bcpfl\b/.test(t)) return 'CPFL';
    if (/\bneoenergia\b/.test(t)) return 'Neoenergia';
    return null;
  }

  function parseBill(text) {
    if (typeof text !== 'string') throw new TypeError('O texto da conta deve ser uma string.');
    const lines = text.slice(0,100000).split(/\r?\n/).map(l => l.replace(/\s+/g,' ').trim()).filter(Boolean);
    const joined = lines.join('\n');
    const r = {
      distributor:null, city:null, state:null, address:null, cep:null,
      consumerClass:null, subgroup:null, consumptionKwh:null, injectedKwh:null,
      history:[], averageMonthlyKwh:null, tariffBrlPerKwh:null,
      tariffFlag:null, totalBrl:null, billingMonth:null, warnings:[]
    };
    const cep = joined.match(/\bCEP\s*[:.-]?\s*(\d{5})[-.\s]?(\d{3})\b/i) || joined.match(/\b(\d{5})-(\d{3})\b/);
    if (cep) r.cep = cep[1] + '-' + cep[2];

    const history = new Map(), candidates = [];
    let inHistory = false;
    lines.forEach((line,i) => {
      const n = norm(line);
      let m;
      if (!r.address && /^(endereco(?:\s+da\s+unidade(?:\s+consumidora)?)?|end\.?)\s*:/.test(n)) {
        r.address = line.replace(/^[^:]*:\s*/, '').trim() || lines[i+1] || null;
      } else if (!r.address && /^(rua|avenida|av\.|travessa|rodovia|alameda|praca|estrada)\s+/.test(n)) {
        r.address = line;
      }

      const label = line.match(/^(?:cidade|munic[ií]pio|localidade)\s*:\s*(.+)$/i);
      if (!r.city) {
        const candidate = (label ? label[1] : line).replace(/\s*[,;-]?\s*(?:CEP\s*:?\s*)?\b\d{5}-?\d{3}\b.*$/i,'').trim();
        const cm = candidate.match(new RegExp('^([\\p{L}][\\p{L} .\'\\-]*?)\\s*[-/ ]\\s*(' + UFS + ')$','iu'));
        if (cm && (label || /[-/]/.test(candidate)) && /^[A-Z]{2}$/.test(cm[2])) {
          r.city = cm[1].trim(); r.state = cm[2];
        } else if (cm && /^[A-Z]{2}$/.test(cm[2]) && /\bCEP\b|\d{5}-\d{3}/i.test(line)) {
          r.city = cm[1].trim(); r.state = cm[2];
        }
      }

      if (/historico(?:\s+de)?(?:\s+consumo)?|consumo\s+(?:dos\s+)?ultimos\s+\d+\s+meses/.test(n)) {
        inHistory = true;
        return;
      }
      if (inHistory) {
        const re = /\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|0?[1-9]|1[0-2])\s*[\/.-]\s*(20\d{2}|\d{2})\b\s*[:|=]?\s*(\d+(?:[.,]\d+)?)/ig;
        let found = false;
        while ((m = re.exec(n)) !== null) {
          const month = MONTHS[m[1]] || Number(m[1]);
          const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
          const kwh = parseNumber(m[3]);
          if (month >= 1 && month <= 12 && kwh !== null) {
            history.set(year + '-' + String(month).padStart(2,'0'),kwh); found=true;
          }
        }
        if (found) return;
        if (/^(itens|descricao|total|valor total|tributos|informacoes|dados|vencimento|ref)/.test(n)) inHistory=false;
      }

      if (/\b(injetad[oa]|compensad[oa])\b/.test(n)) {
        m = n.match(new RegExp(NUM + '\\s*kwh\\b')) || n.match(new RegExp('\\bkwh\\s+' + NUM));
        if (m) r.injectedKwh = parseNumber(m[1]);
        else r.injectedKwh = r.injectedKwh ?? 0;
        return;
      }

      m = n.match(/(?:mes\s*(?:de\s*)?referencia|referencia|ref\.?)\s*[:\-]?\s*(0?[1-9]|1[0-2]|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s*\/\s*(20\d{2})/);
      if (m) r.billingMonth = m[2] + '-' + String(MONTHS[m[1]] || Number(m[1])).padStart(2,'0');

      m = n.match(new RegExp('(?:total\\s+a\\s+pagar|valor\\s+total(?:\\s+a\\s+pagar)?|total\\s+da\\s+(?:fatura|conta)|valor\\s+a\\s+pagar|^total)\\s*[:\\-]?\\s*(?:r\\$\\s*)?' + NUM));
      if (m) {
        const v = parseNumber(m[1]);
        if (!/^total\b/.test(n) || /total\s+(a\s+pagar|da\s+(fatura|conta))/.test(n) || r.totalBrl === null) r.totalBrl=v;
      }

      m = n.match(new RegExp('(?:tarifa(?:\\s+(?:unitaria|aplicada|de\\s+energia))?|preco\\s+unitario)[^\\n\\d]{0,25}(?:r\\$\\s*)?' + NUM));
      if (m) {
        const v=parseNumber(m[1]);
        if(v>0 && v<=20)r.tariffBrlPerKwh=v;
      }

      if (/bandeira|\bband\b|reativ|geracao|credit/.test(n)) return;
      m = n.match(new RegExp('consumo(?:\\s+(?:ativo|faturado|medido|total|do\\s+mes|mensal))*\\s*(?:\\(\\s*kwh\\s*\\)|kwh)?\\s*[:=]\\s*' + NUM));
      if (!m) m=n.match(new RegExp('^consumo(?:\\s+(?:ativo|faturado|medido|total|do\\s+mes|mensal))*\\s+(?:kwh\\s+)?' + NUM + '(?:\\s*kwh)?$'));
      if (m) candidates.push({p:1,v:parseNumber(m[1])});
      else if (/energia\s+(?:eletrica|ativa|fornecida|consumida)|consumo\s+(?:ativo|te|tusd)|energia\s+kwh|consumo\s+kwh/.test(n)) {
        m=n.match(new RegExp('\\bkwh\\b\\s+' + NUM + '(?:\\s+(?:r\\$\\s*)?' + NUM + ')'));
        if(m){
          candidates.push({p:2,v:parseNumber(m[1])});
          const tariff=parseNumber(m[2]);
          if(r.tariffBrlPerKwh===null && tariff>0 && tariff<=20 && !/\b(tusd|te)\b/.test(n))r.tariffBrlPerKwh=tariff;
        }else{
          m=n.match(new RegExp(NUM+'\\s*kwh\\b')) || n.match(new RegExp('\\bkwh\\s+'+NUM));
          if(m)candidates.push({p:2,v:parseNumber(m[1])});
        }
      }
    });

    r.distributor=detectDistributor(joined,r.state);
    const nt=norm(joined);
    let m=nt.match(/(?:classificacao|classe)\s*[:\-]?\s*(residencial(?:\s+baixa\s+renda)?|comercial|industrial|rural|poder publico|servico publico|iluminacao publica)/);
    if(!m)m=nt.match(/\b(residencial(?:\s+baixa\s+renda)?)\b/);
    if(m)r.consumerClass=m[1];
    m=joined.match(/\bsubgrupo\s*[:\-]?\s*(A[1-4]A?|AS|B[1-4]A?)\b/i) ||
      joined.match(/\b(B[1-4]|A[1-4]|AS)\b[^\n]*(?:residencial|convencional|comercial|industrial)/i);
    if(m)r.subgroup=m[1].toUpperCase();

    m=nt.match(/\bbandeira(?:\s+tarifaria)?\s*[:\-]?\s*(verde|amarela|vermelha(?:\s*(?:patamar\s*|p)?[12])?)/) ||
      nt.match(/\b(?:adicional|adic\.?)\s*(?:de\s*)?band(?:eira)?\.?\s*[:\-]?\s*(verde|amarela|vermelha(?:\s*(?:patamar\s*|p)?[12])?)/);
    if(m)r.tariffFlag=m[1];

    candidates.sort((a,b)=>a.p-b.p);
    const chosen=candidates.find(c=>c.v!==null&&c.v>=0);
    if(chosen)r.consumptionKwh=chosen.v;
    r.history=[...history.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-12).map(([month,kwh])=>({month,kwh}));
    if(r.history.length>=3)r.averageMonthlyKwh=round(r.history.reduce((s,h)=>s+h.kwh,0)/r.history.length);
    else if(r.consumptionKwh!==null){
      r.averageMonthlyKwh=r.consumptionKwh;
      r.warnings.push('Média baseada apenas no consumo da fatura atual; histórico insuficiente.');
    }
    if(r.consumptionKwh===null)r.warnings.push('Consumo atual não identificado; confira manualmente.');
    if(r.injectedKwh!==null)r.warnings.push('Fatura com energia injetada ou compensada; confirme o consumo antes de dimensionar.');
    if(!r.city&&!r.cep)r.warnings.push('Localização não identificada.');
    return r;
  }

  function minimizeBill(p) {
    if(!p || typeof p!=='object')throw new TypeError('Dados da conta inválidos.');
    return {
      distributor:p.distributor||null,city:p.city||null,state:p.state||null,
      cepPrefix:p.cep?String(p.cep).replace(/\D/g,'').slice(0,5):null,
      consumerClass:p.consumerClass||null,subgroup:p.subgroup||null,
      consumptionKwh:p.consumptionKwh??null,averageMonthlyKwh:p.averageMonthlyKwh??null,
      history:Array.isArray(p.history)?p.history.map(h=>({month:h.month,kwh:h.kwh})):[],
      tariffBrlPerKwh:p.tariffBrlPerKwh??null,tariffFlag:p.tariffFlag||null
    };
  }


  function suggestSensitiveRegions(data) {
    let lines=[];
    if(data && Array.isArray(data.blocks))lines=data.blocks.flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[]));
    else if(data && Array.isArray(data.lines))lines=data.lines;
    else if(data && Array.isArray(data.words)){
      const groups=new Map();
      data.words.forEach((w,i)=>{
        const key=w.line!=null?w.line:i;
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(w);
      });
      lines=[...groups.values()].map(words=>({words,text:words.map(w=>w.text).join(' ')}));
    }
    const out=[];
    function add(line,reason){
      if(!line)return;
      const boxes=(line.words||[]).map(w=>w.bbox).filter(Boolean);
      let b=line.bbox;
      if(!b&&boxes.length)b={x0:Math.min(...boxes.map(x=>x.x0)),y0:Math.min(...boxes.map(x=>x.y0)),
        x1:Math.max(...boxes.map(x=>x.x1)),y1:Math.max(...boxes.map(x=>x.y1))};
      if(!b)return;
      const existing=out.find(x=>x.x===b.x0&&x.y===b.y0&&x.width===b.x1-b.x0&&x.height===b.y1-b.y0);
      if(existing){if(!existing.reasons.includes(reason))existing.reasons.push(reason);}
      else out.push({x:b.x0,y:b.y0,width:b.x1-b.x0,height:b.y1-b.y0,reasons:[reason]});
    }
    lines.forEach((line,i)=>{
      const t=norm(line.text||(line.words||[]).map(w=>w.text).join(' '));
      const reasons=[];
      if(/\bcpf\b|\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}\b/.test(t))reasons.push('cpf');
      if(/\bcep\b|\b\d{5}-\d{3}\b/.test(t))reasons.push('cep');
      if(/\b(nome|cliente|titular|consumidor|beneficiario)\b/.test(t))reasons.push('nome');
      if(/\b(endereco|logradouro)\b|^(rua|avenida|av\.|travessa|rodovia|alameda|praca)\s/.test(t))reasons.push('endereco');
      if(/\b(unidade\s+consumidora|uc|instalacao|conta\s+contrato|numero\s+do\s+cliente|medidor)\b/.test(t))reasons.push('unidade');
      if(/\b(pix|codigo\s+de\s+barras|linha\s+digitavel)\b/.test(t) ||
         (t.replace(/\D/g,'').length>=40&&/^[\d\s.\-]+$/.test(t)))reasons.push('pagamento');
      reasons.forEach(reason=>add(line,reason));
      if(reasons.length&&/:\s*$/.test(t))add(lines[i+1],reasons[0]);
    });
    return out;
  }

  function makeCanvas(w,h){
    if(!root.document)throw new Error('Canvas disponível somente no navegador.');
    const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;
  }

  function clearCanvas(c){if(c){c.width=0;c.height=0;}}

  // Cria uma nova imagem. Preto opaco é o padrão; desfoque não garante anonimização.
  function redactImage(canvas,boxes,options={}){
    if(!canvas||!canvas.width||!canvas.height)throw new TypeError('Canvas inválido.');
    if(!Array.isArray(boxes))throw new TypeError('Informe uma lista de regiões.');
    const padding=Math.max(0,Number(options.padding??4));
    if(!Number.isFinite(padding))throw new TypeError('Margem inválida.');
    const out=makeCanvas(canvas.width,canvas.height);
    try{
      const ctx=out.getContext('2d');
      if(!ctx)throw new Error('Canvas 2D indisponível.');
      ctx.drawImage(canvas,0,0);
      for(const b of boxes){
        if(!b||![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<=0||b.height<=0)
          throw new TypeError('Região de ocultação inválida.');
        const x=Math.max(0,Math.floor(b.x-padding)),y=Math.max(0,Math.floor(b.y-padding));
        const x2=Math.min(out.width,Math.ceil(b.x+b.width+padding));
        const y2=Math.min(out.height,Math.ceil(b.y+b.height+padding));
        if(x2<=x||y2<=y)continue;
        ctx.save();
        ctx.beginPath();ctx.rect(x,y,x2-x,y2-y);ctx.clip();
        if(options.mode==='blur'&&typeof ctx.filter==='string'&&ctx.filter==='none'){
          ctx.filter='blur(12px)';
          ctx.drawImage(canvas,0,0);
        }else{
          ctx.fillStyle='#000000';ctx.fillRect(x,y,x2-x,y2-y);
        }
        ctx.restore();
      }
      return out;
    }catch(e){clearCanvas(out);throw e;}
  }

  function cropImage(canvas,b){
    if(!canvas||!b||![b.x,b.y,b.width,b.height].every(Number.isFinite))throw new TypeError('Recorte inválido.');
    const x=Math.max(0,Math.floor(b.x)),y=Math.max(0,Math.floor(b.y));
    const w=Math.min(canvas.width,Math.ceil(b.x+b.width))-x;
    const h=Math.min(canvas.height,Math.ceil(b.y+b.height))-y;
    if(w<=0||h<=0)throw new RangeError('Recorte fora da imagem.');
    const out=makeCanvas(w,h);
    out.getContext('2d').drawImage(canvas,x,y,w,h,0,0,w,h);
    return out;
  }

  // Reencode remove EXIF do arquivo de origem. Apenas cria um Blob local.
  function exportImage(canvas){
    return new Promise((resolve,reject)=>{
      if(!canvas||!canvas.width||!canvas.height){reject(new TypeError('Canvas inválido.'));return;}
      canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Falha ao exportar imagem.')),'image/png');
    });
  }

  async function preprocessImage(file,options={}){
    if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type||''))throw new TypeError('Use uma imagem JPEG, PNG ou WebP.');
    if(file.size>20*1024*1024)throw new RangeError('Imagem maior que 20 MB.');
    let url=null,img=null,canvas=null;
    try{
      url=root.URL.createObjectURL(file);
      img=root.document.createElement('img');
      await new Promise((resolve,reject)=>{
        img.onload=resolve;img.onerror=()=>reject(new Error('Não foi possível abrir a imagem.'));img.src=url;
      });
      const side=Math.max(img.naturalWidth,img.naturalHeight);
      const maxSide=Math.min(3000,Math.max(800,Number(options.maxSide)||2400));
      const scale=Math.min(maxSide/side,Math.max(1,1600/side));
      canvas=makeCanvas(Math.max(1,Math.round(img.naturalWidth*scale)),Math.max(1,Math.round(img.naturalHeight*scale)));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw new Error('Canvas 2D indisponível.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
      const hist=new Uint32Array(256);
      for(let i=0;i<d.length;i+=4){
        const g=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);
        d[i]=d[i+1]=d[i+2]=g;hist[g]++;
      }
      if(options.threshold===true){
        const total=d.length/4;
        let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
        let w=0,partial=0,best=-1,threshold=127;
        for(let i=0;i<256;i++){
          w+=hist[i];if(!w)continue;
          const rest=total-w;if(!rest)break;
          partial+=i*hist[i];
          const diff=partial/w-(sum-partial)/rest,variance=w*rest*diff*diff;
          if(variance>best){best=variance;threshold=i;}
        }
        for(let i=0;i<d.length;i+=4){const v=d[i]>threshold?255:0;d[i]=d[i+1]=d[i+2]=v;}
      }
      ctx.putImageData(pixels,0,0);d.fill(0);
      return canvas;
    }catch(e){clearCanvas(canvas);throw e;}
    finally{
      if(url)root.URL.revokeObjectURL(url);
      if(img)img.removeAttribute('src');
    }
  }

  let loading=null;
  function loadScript(src){
    if(root.Tesseract)return Promise.resolve(root.Tesseract);
    if(!loading)loading=new Promise((resolve,reject)=>{
      const s=root.document.createElement('script');s.src=src;s.async=true;
      s.onload=()=>root.Tesseract?resolve(root.Tesseract):reject(new Error('Tesseract.js indisponível.'));
      s.onerror=()=>{s.remove();reject(new Error('Falha ao carregar Tesseract.js.'));};
      root.document.head.appendChild(s);
    }).catch(e=>{loading=null;throw e;});
    return loading;
  }

  // Diretório opcional com tesseract.min.js, worker.min.js,
  // tesseract-core-lstm.wasm.js e por.traineddata.gz.
  async function recognizeBill(file,options={}){
    let canvas=null,worker=null,keep=false;
    try{
      canvas=await preprocessImage(file,options);
      const base=options.selfHostBase?String(options.selfHostBase).replace(/\/$/,''):null;
      const T=await loadScript(base?base+'/tesseract.min.js':CDN);
      const config={logger:()=>{},cacheMethod:'none'};
      if(base)Object.assign(config,{workerPath:base+'/worker.min.js',
        corePath:base+'/tesseract-core-lstm.wasm.js',langPath:base,gzip:true});
      worker=await T.createWorker('por',1,config);
      const res=await worker.recognize(canvas,{}, {text:true,blocks:true});
      const data=res.data||{};
      const output={
        parsed:parseBill(data.text||''),
        confidence:Number.isFinite(data.confidence)?data.confidence:null,
        sensitiveBoxes:suggestSensitiveRegions(data),
        width:canvas.width,height:canvas.height,image:null,
        dispose(){clearCanvas(this.image);this.image=null;this.parsed=null;this.sensitiveBoxes=[];}
      };
      if(options.keepImage===true){output.image=canvas;keep=true;}
      return output;
    }catch(e){
      // Não registra nem propaga o texto reconhecido.
      throw new Error(e && e.message ? e.message : 'Falha no OCR local.');
    }finally{
      if(worker)await worker.terminate();
      if(canvas&&!keep)clearCanvas(canvas);
    }
  }

  let geoQueue=Promise.resolve(),lastGeo=0,dataLoading=null;
  const geoCache=new Map();
  const scriptBase=root.document&&root.document.currentScript?new URL('../',root.document.currentScript.src).href:null;

  async function requestJson(url,options={}){
    const doFetch=options.fetch||root.fetch||globalThis.fetch;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    const abort=()=>controller.abort();
    if(options.signal){
      if(options.signal.aborted)controller.abort();
      else options.signal.addEventListener('abort',abort,{once:true});
    }
    try{
      const headers={};
      if(!root.document&&options.identify)
        headers['User-Agent']='RenewHub/1.0 (+https://github.com/andersonsantos221509-source/renewhub)';
      const res=await doFetch(url,{headers,signal:controller.signal,credentials:'omit',referrerPolicy:'strict-origin'});
      if(!res.ok)throw new Error('Falha na consulta externa (HTTP '+res.status+').');
      return await res.json();
    }finally{
      clearTimeout(timer);
      if(options.signal)options.signal.removeEventListener('abort',abort);
    }
  }

  function geocode(p,options){
    const params=new URLSearchParams({format:'jsonv2',limit:'1',countrycodes:'br','accept-language':'pt-BR'});
    // Município e UF bastam para a irradiância; não envia o endereço completo.
    if(p.city&&p.state)params.set('q',p.city+', '+p.state+', Brasil');
    else if(p.cep)params.set('postalcode',String(p.cep));
    else return Promise.reject(new Error('Informe cidade e UF ou CEP para estimar a geração.'));
    const url='https://nominatim.openstreetmap.org/search?'+params;
    if(geoCache.has(url))return Promise.resolve(geoCache.get(url));
    const task=geoQueue.catch(()=>{}).then(async()=>{
      if(geoCache.has(url))return geoCache.get(url);
      const wait=Math.max(0,1100-(Date.now()-lastGeo));
      if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
      if(options.signal&&options.signal.aborted)throw new Error('Consulta cancelada.');
      lastGeo=Date.now();
      const data=await requestJson(url,{...options,identify:true});
      if(!Array.isArray(data)||!data.length)throw new Error('Localização não encontrada.');
      const lat=Number(data[0].lat),lon=Number(data[0].lon);
      if(!Number.isFinite(lat)||!Number.isFinite(lon))throw new Error('Coordenadas inválidas.');
      const location={lat:round(lat,3),lon:round(lon,3)};
      if(geoCache.size>=20)geoCache.delete(geoCache.keys().next().value);
      geoCache.set(url,location);
      return location;
    });
    geoQueue=task.catch(()=>{});
    return task;
  }

  async function loadTariffs(options){
    if(options.tariffData)return options.tariffData;
    if(root.RenewHubBrazilData)return root.RenewHubBrazilData;
    if(typeof module!=='undefined'&&module.exports)return require('../data/brazil-energy.js');
    if(!dataLoading)dataLoading=new Promise((resolve,reject)=>{
      const s=root.document.createElement('script');
      s.src=new URL('data/brazil-energy.js',scriptBase||root.document.baseURI).href;
      s.onload=()=>root.RenewHubBrazilData?resolve(root.RenewHubBrazilData):reject(new Error('Tarifas ANEEL indisponíveis.'));
      s.onerror=()=>{s.remove();reject(new Error('Falha ao carregar tarifas ANEEL.'));};
      root.document.head.appendChild(s);
    }).catch(e=>{dataLoading=null;throw e;});
    return dataLoading;
  }

  async function estimateFromBill(p,options={}){
    if(options.consent!==true)throw new Error('Confirme o envio da localização para estimar a geração.');
    if(!p||!Number.isFinite(p.averageMonthlyKwh)||p.averageMonthlyKwh<=0)
      throw new Error('Informe um consumo mensal maior que zero.');
    const pr=options.performanceRatio??.85,panelW=options.panelWatts??550;
    if(!(pr>0&&pr<=1)||!(panelW>0))throw new RangeError('Parâmetros de dimensionamento inválidos.');
    const location=await geocode(p,options);
    const params=new URLSearchParams({parameters:'ALLSKY_SFC_SW_DWN',community:'RE',
      longitude:String(location.lon),latitude:String(location.lat),format:'JSON'});
    const nasa=await requestJson('https://power.larc.nasa.gov/api/temporal/climatology/point?'+params,options);
    const v=nasa?.properties?.parameter?.ALLSKY_SFC_SW_DWN||{};
    const keys=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    const days=[31,28,31,30,31,30,31,31,30,31,30,31];
    const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
    let annual;
    if(keys.every(k=>valid(v[k])))annual=keys.reduce((s,k,i)=>s+v[k]*days[i]*pr,0);
    else if(valid(v.ANN))annual=v.ANN*365*pr;
    else throw new Error('Irradiância NASA POWER indisponível para esta localização.');

    const requiredKwp=p.averageMonthlyKwh*12/annual;
    const panelCount=Math.ceil(requiredKwp*1000/panelW);
    const warnings=[...(Array.isArray(p.warnings)?p.warnings:[])];
    let tariff=null,tariffSource=null,data=null;
    try{data=await loadTariffs(options);}catch(_){warnings.push('Tarifas ANEEL indisponíveis.');}
    const today=options.today||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',
      year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const residential=(!p.consumerClass||p.consumerClass==='residencial')&&(!p.subgroup||p.subgroup==='B1');
    const distributor=options.distributor||p.distributor;
    if(data&&residential){
      const matches=(data.aneel?.tariffs||[]).filter(t=>norm(t.distributor)===norm(distributor)&&t.start<=today&&t.end>=today);
      if(matches.length===1){tariff=matches[0].brlPerKwh;tariffSource='ANEEL';}
    }
    if(tariff===null&&Number.isFinite(p.tariffBrlPerKwh)&&p.tariffBrlPerKwh>0){
      tariff=p.tariffBrlPerKwh;tariffSource='fatura';
    }
    if(tariff===null)warnings.push('Tarifa não identificada; selecione a distribuidora ou informe a tarifa.');
    if(!residential)warnings.push('A base ANEEL integrada contém somente tarifas residenciais B1 convencionais.');
    return {
      location,averageMonthlyKwh:p.averageMonthlyKwh,
      irradianceKwhM2Day:valid(v.ANN)?v.ANN:round(annual/pr/365,3),
      performanceRatio:pr,requiredKwp:round(requiredKwp),panelCount,
      installedKwp:round(panelCount*panelW/1000),
      estimatedMonthlyGenerationKwh:round(panelCount*panelW/1000*annual/12),
      tariffBrlPerKwh:tariff,tariffSource,
      estimatedMonthlyEnergyCostBrl:tariff===null?null:round(p.averageMonthlyKwh*tariff),
      warnings,
      attribution:'Localização © OpenStreetMap contributors; irradiância NASA POWER; tarifas ANEEL.'
    };
  }

  // Adaptador opcional para o contrato da página conta-energia.html.
  // Não registra nada automaticamente: a instalação deve ser explícita.
  function createBillExtractor(options={}){
    return async function(file,context={}){
      const signal=context.signal;
      if(signal&&signal.aborted)throw new Error('Consulta cancelada.');
      if(context.onProgress)context.onProgress('processing',0);
      const session=await recognizeBill(file,options);
      try{
        if(signal&&signal.aborted)throw new Error('Consulta cancelada.');
        const p=session.parsed;
        if(context.onProgress)context.onProgress('processing',100);
        return {
          distribuidora:p.distributor,
          mesReferencia:p.billingMonth,
          consumoKwh:p.consumptionKwh,
          valorTotal:p.totalBrl,
          tarifaKwh:p.tariffBrlPerKwh,
          source:'ocr'
        };
      }finally{session.dispose();}
    };
  }

  return {createBillExtractor,parseBill,minimizeBill,recognizeBill,preprocessImage,suggestSensitiveRegions,
    redactImage,cropImage,exportImage,clearCanvas,estimateFromBill,clearCache(){geoCache.clear();}};
});
