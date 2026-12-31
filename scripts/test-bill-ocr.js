#!/usr/bin/env node
// Todos os textos, nomes e identificadores abaixo são SINTÉTICOS.
const assert=require('assert');
const vm=require('vm');
const fs=require('fs');
const path=require('path');
const bill=require('../js/bill-ocr.js');

const synthetic=[
 'DADOS SINTÉTICOS PARA TESTE — ENEL CE',
 'Nome: PESSOA FICTICIA',
 'CPF: 000.000.000-00',
 'Endereço: Rua Exemplo, 100',
 'Fortaleza - CE',
 'CEP: 60000-000',
 'Unidade consumidora: 0000000000',
 'Classificação: Residencial',
 'Subgrupo: B1',
 'Referência: 12/2026',
 'Energia Ativa Fornecida kWh 320 0,85000 272,00',
 'Bandeira tarifária: Amarela',
 'Histórico de consumo',
 ...Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')+'/2026 '+String(250+i*10)),
 'TOTAL A PAGAR R$ 1.272,50'
].join('\n');

(async()=>{
 const p=bill.parseBill(synthetic);
 assert.strictEqual(p.distributor,'ENEL CE');
 assert.strictEqual(p.city,'Fortaleza');
 assert.strictEqual(p.state,'CE');
 assert.strictEqual(p.cep,'60000-000');
 assert.strictEqual(p.consumerClass,'residencial');
 assert.strictEqual(p.subgroup,'B1');
 assert.strictEqual(p.consumptionKwh,320);
 assert.strictEqual(p.history.length,12);
 assert.strictEqual(p.averageMonthlyKwh,305);
 assert.strictEqual(p.tariffBrlPerKwh,.85);
 assert.strictEqual(p.tariffFlag,'amarela');
 assert.strictEqual(p.totalBrl,1272.5);
 assert.strictEqual(p.billingMonth,'2026-12');

 const distributors=[
  ['Neoenergia Coelba','Salvador - BA','COELBA'],
  ['Celpe','Recife - PE','Neoenergia PE'],
  ['Cosern','Natal - RN','COSERN'],
  ['Elektro','Campinas - SP','ELEKTRO'],
  ['CPFL Paulista','Campinas - SP','CPFL-PAULISTA'],
  ['CEMIG','Belo Horizonte - MG','CEMIG-D'],
  ['Light','Rio de Janeiro - RJ','LIGHT SESA'],
  ['Equatorial','Belém - PA','EQUATORIAL PA'],
  ['Copel','Curitiba - PR','COPEL-DIS']
 ];
 for(const [brand,city,expected] of distributors){
   const q=bill.parseBill(['TESTE SINTÉTICO',brand,city,'Consumo (kWh): 1.250','Tarifa: R$ 0,91/kWh','Valor total: R$ 1.137,50'].join('\n'));
   assert.strictEqual(q.distributor,expected,brand);
   assert.strictEqual(q.consumptionKwh,1250,brand);
   assert.strictEqual(q.tariffBrlPerKwh,.91,brand);
   assert.strictEqual(q.totalBrl,1137.5,brand);
 }
 const solar=bill.parseBill('TESTE SINTÉTICO\nEnergia Injetada kWh 100\nConsumo: 200 kWh\nSubgrupo: B3\nClasse: Comercial');
 assert.strictEqual(solar.consumptionKwh,200);
 assert.strictEqual(solar.injectedKwh,100);
 assert.ok(solar.warnings.some(w=>w.includes('injetada')));
 assert.strictEqual(bill.parseBill('').consumptionKwh,null);
 assert.throws(()=>bill.parseBill(null),TypeError);

 const min=bill.minimizeBill(p);
 assert.strictEqual(min.cepPrefix,'60000');
 assert.ok(!JSON.stringify(min).includes('Rua Exemplo'));
 assert.ok(!('address' in min)&&!('cep' in min));

 const sensitive=[
  ['Nome:',10],['PESSOA FICTICIA',30],['CPF: 000.000.000-00',50],
  ['Endereço: Rua Exemplo, 100',70],['CEP: 60000-000',90],
  ['Unidade consumidora: 0000000000',110],['PIX',130],['Consumo: 320 kWh',150]
 ];
 const ocr={blocks:[{paragraphs:[{lines:sensitive.map(([text,y])=>({
   text,words:[{text,bbox:{x0:10,y0:y,x1:200,y1:y+15}}]
 }))}]}]};
 const boxes=bill.suggestSensitiveRegions(ocr);
 assert.deepStrictEqual(boxes.map(b=>b.y),[10,30,50,70,90,110,130]);

 // Canvas simulado apenas para verificar operações de desenho e limites.
 const calls=[];
 const ctx={filter:'none',drawImage(...a){calls.push(['draw',...a]);},save(){},restore(){},
   beginPath(){},rect(){},clip(){},fillRect(...a){calls.push(['fill',this.fillStyle,...a]);}};
 const context={window:null};
 const root={document:{createElement(){return {width:0,height:0,getContext(){return ctx;}};}}};
 root.window=root;
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/bill-ocr.js'),'utf8'),root);
 const api=root.RenewHubBillOCR;
 const source={width:220,height:180};
 const redacted=api.redactImage(source,[{x:0,y:10,width:30,height:20}],{padding:4});
 assert.notStrictEqual(redacted,source);
 assert.deepStrictEqual(calls.find(c=>c[0]==='fill'),['fill','#000000',0,6,34,28]);
 assert.throws(()=>api.redactImage(source,[{x:0,y:0,width:-1,height:2}]),/Região de ocultação inválida/);

 await assert.rejects(()=>bill.estimateFromBill(p),/Confirme/);
 const requests=[];
 const fetch=async url=>{
   requests.push(String(url));
   if(String(url).includes('nominatim.openstreetmap.org')){
     return {ok:true,json:async()=>[{lat:'-3.7319',lon:'-38.5267'}]};
   }
   if(String(url).includes('power.larc.nasa.gov')){
     return {ok:true,json:async()=>({properties:{parameter:{ALLSKY_SFC_SW_DWN:{ANN:5}}}})};
   }
   throw new Error('URL inesperada');
 };
 const tariffData=require('../data/brazil-energy.js');
 const expectedTariff=tariffData.aneel.tariffs.find(t=>t.distributor==='ENEL CE');
 // Usa a data inicial do registro para o teste continuar válido no futuro.
 const options={consent:true,fetch,today:expectedTariff.start};
 const e=await bill.estimateFromBill(p,options);
 assert.strictEqual(requests.length,2);
 const geo=new URL(requests[0]);
 assert.strictEqual(geo.searchParams.get('countrycodes'),'br');
 assert.ok(!requests[0].includes('Rua'));
 assert.strictEqual(e.requiredKwp,round(305*12/(5*365*.85)));
 assert.strictEqual(e.panelCount,Math.ceil((305*12/(5*365*.85))*1000/550));
 assert.strictEqual(e.tariffSource,'ANEEL');
 assert.strictEqual(e.tariffBrlPerKwh,expectedTariff.brlPerKwh);
 const again=await bill.estimateFromBill({...p,subgroup:'B3',consumerClass:'comercial'},options);
 assert.strictEqual(requests.length,3,'geocodificação deve usar cache');
 assert.strictEqual(again.tariffSource,'fatura');
 bill.clearCache();
 console.log('[OK] OCR de conta: parser sintético, ocultação, minimização e estimativa');
 function round(n){return Number(n.toFixed(2));}
})().catch(err=>{console.error(err);process.exitCode=1;});
