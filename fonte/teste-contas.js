// Uso: node teste-contas.js <caminho da página> <caminho do harness de saída>
const fs = require('fs');
const [,, pagePath, harnessPath] = process.argv;
const h = fs.readFileSync(pagePath, 'utf8');
const scripts = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (scripts.length !== 2) throw new Error('esperava 2 scripts, achei ' + scripts.length);
new Function(scripts[1]); // só checa a sintaxe da parte de tela
const mod = { exports: {} };
new Function('module', scripts[0])(mod);
const c = mod.exports;

let fails = 0;
const eq = (nome, got, exp, tol = 0.005) => {
  const ok = typeof exp === 'number' ? Math.abs(got - exp) <= tol : got === exp;
  if (!ok) { fails++; console.log('FALHOU', nome, 'obtido', got, 'esperado', exp); } else console.log('ok', nome, typeof got === 'number' ? Math.round(got * 1000) / 1000 : got);
};

const cfg = c.normCfg({ aluguel: 700, kmLimite: 1500, kmExced: 0.5, precoComb: 6, consumoGas: 12, combTipo: 'gasolina', metaMensal: 4000, kmPlan: 1500,
  kmPessSem: 100, despDia: 30, diasSem: 6, horasDia: 10, aprov: 70, inicioSem: 1 });
const dias = {
  '2026-11-23': { uber: 300, n99: 100, odoIni: 45000, odoFim: 45250, horas: 10, abast: 120, gastos: [{ nome: 'Lanche', valor: 25 }, { nome: 'Água', valor: 5 }] },
  '2026-11-24': { uber: 350, n99: 80, odoIni: 45262, odoFim: 45522, horas: 10, gastos: [{ nome: 'Lavagem', valor: 40 }] },
  '2026-11-25': { uber: 280, n99: 60, km: 200, horas: 8, gastos: [] },
  '2026-11-26': { uber: 320, n99: 90, odoIni: 45740, odoFim: 45990, horas: 9, gastos: [{ nome: 'Pedágio', valor: 12 }] },
};
const D = c.derivar(dias);
eq('cfgOk', c.cfgOk(cfg), true);
eq('km turno 24', D['2026-11-24'].km, 260); eq('km fora 24', D['2026-11-24'].kmPess, 12);
eq('km manual 25', D['2026-11-25'].km, 200); eq('km fora 26 (desconta o dia manual)', D['2026-11-26'].kmPess, 18);
eq('ultimoOdo antes de 27', c.ultimoOdo(dias, '2026-11-27'), 45990);
const ck = c.custoKm(cfg, D); eq('custo/km estimado', ck.v, 0.5); eq('real?', ck.real, false);
const m = c.minimos(cfg, ck.v);
eq('receita necessaria', m.receitaNec, 2553.0769); eq('min por km turno', m.porKm, 1.82363); eq('min por km oferta', m.porKmOferta, 2.60518);
eq('min por hora', m.porHora, 42.5513); eq('min por minuto oferta', m.porMinOferta, 1.01313); eq('km extra min', m.kmExtraMin, 1);
eq('weekStart', c.weekStart('2026-11-27', 1), '2026-11-23');
const w = c.resultadoSemana(cfg, ck.v, D, '2026-11-23');
eq('semana fat', w.fat, 1580); eq('semana km total', w.kmTot, 990); eq('semana desp', w.desp, 82); eq('semana lucro', w.lucro, 303);
eq('semana km restantes', w.kmRest, 510); eq('semana precisa/km', w.precisaKm, 1.71584);
const o = c.orcamentoDia(cfg, ck.v, D, '2026-11-27');
eq('orcamento dias restantes', o.diasRest, 2); eq('orcamento faturar', o.fat, 467.538); eq('orcamento km', o.km, 255); eq('orcamento por hora', o.porHora, 46.7538);
const vazio = c.orcamentoDia(cfg, ck.v, {}, '2026-11-23');
eq('orcamento semana vazia = receita/dias', vazio.fat, m.receitaNec / 6); eq('orcamento semana vazia km', vazio.km, 250);
const mes = c.resultadoMes(cfg, ck.v, D, 2026, 11, '2026-11-27');
eq('mes dias corridos', mes.corridos, 5); eq('mes aluguel', mes.alug, 500); eq('mes lucro', mes.lucro, 503); eq('mes projecao', mes.proj, 804.8);
const dez = c.resultadoMes(cfg, ck.v, D, 2026, 12, '2026-11-27'); eq('mes futuro sem aluguel', dez.alug, 0);
const out = c.resultadoMes(cfg, ck.v, D, 2026, 10, '2026-11-27'); eq('mes anterior ao primeiro registro', out.alug, 0);
const r23 = c.resultadoDia(cfg, ck.v, D['2026-11-23'], c.planoDe(cfg, '2026-11-23'));
eq('dia 23 lucro', r23.lucro, 400 - 125 - 30 - 700 / 6); eq('dia 23 R$/km', r23.rkm, 1.6); eq('dia 23 R$/h', r23.rh, 40);
// excedente
const D2 = c.derivar(Object.assign({}, dias, { '2026-11-27': { uber: 900, n99: 0, odoIni: 45990, odoFim: 46690, horas: 12, gastos: [] } }));
const w2 = c.resultadoSemana(cfg, ck.v, D2, '2026-11-23');
eq('excedente km', w2.kmExc, 190); eq('excedente custo', w2.custoExc, 95); eq('semana 2 lucro', w2.lucro, 2480 - 830 - 15 - 82 - 700 - 95);
// troca de carro: salto grande e hodômetro menor não viram km fora do turno
const D3 = c.derivar({ '2026-11-23': { odoIni: 45000, odoFim: 45250 }, '2026-11-24': { odoIni: 12000, odoFim: 12200 }, '2026-11-25': { odoIni: 80000, odoFim: 80100 } });
eq('troca de carro (menor)', D3['2026-11-24'].kmPess, 0); eq('troca de carro (salto)', D3['2026-11-25'].kmPess, 0);
// histórico de plano
const cfgH = Object.assign({}, cfg, { planoHist: [{ ate: '2026-11-22', aluguel: 600, kmLimite: 1200, kmExced: 0.6 }] });
eq('plano semana antiga', c.planoDe(cfgH, '2026-11-16').aluguel, 600); eq('plano semana atual', c.planoDe(cfgH, '2026-11-23').aluguel, 700);
// comparador
const cfgP = Object.assign({}, cfg, { planos: [{ nome: '2.500 km', aluguel: 850, kmLimite: 2500, kmExced: 0.4 }, { nome: 'Livre', aluguel: 1100, kmLimite: 0, kmExced: 0 }] });
const p1 = c.compararPlanos(cfgP, 0.5, 1500, 1.8);
eq('comparador 1500 melhor', p1[0].nome, 'Plano atual'); eq('comparador 1500 sobra atual', p1[0].sobra, 890); eq('comparador 1500 sobra B', p1[1].sobra, 740);
const p2 = c.compararPlanos(cfgP, 0.5, 2200, 1.8);
eq('comparador 2200 melhor', p2[0].nome, '2.500 km'); eq('comparador 2200 sobra B', p2[0].sobra, 1650); eq('comparador 2200 sobra atual', p2.find(p => p.atual).sobra, 1450);
eq('comparador km livre sem excedente', p2.find(p => p.nome === 'Livre').custoExc, 0);
// combustível
const f1 = c.compararCombustivel(cfg, 3.9, 6); eq('etanol melhor', f1.melhor, 'etanol'); eq('etanol custo/km', f1.cE, 3.9 / 8.4); eq('limite 70%', f1.limite, 0.7);
eq('gasolina melhor', c.compararCombustivel(cfg, 4.5, 6).melhor, 'gasolina'); eq('sem precos', c.compararCombustivel(cfg, 0, 6), null);
const cfgE = c.normCfg(Object.assign({}, cfg, { combTipo: 'etanol', precoComb: 4.2 })); eq('custo/km no etanol', c.custoKm(cfgE, {}).v, 0.5);
// tabela de bolso
const t = c.tabelaBolso(m); eq('bolso 5 km', t.kms[3].v, 13.1); eq('bolso 10 min', t.mins[1].v, 10.2);
// dias da semana
const ds = c.porDiaDaSemana(cfg, ck.v, D); eq('segunda R$/h', ds[1].rh, 40); eq('quarta R$/h', ds[3].rh, 42.5);
// média real depois de 3.000 km
const big = {}; for (let i = 0; i < 14; i++) big['2026-10-' + String(i + 1).padStart(2, '0')] = { km: 250, uber: 500, abast: 110, gastos: [] };
const ckR = c.custoKm(cfg, c.derivar(big)); eq('media real ativa', ckR.real, true); eq('media real valor', ckR.v, 0.44);
// formato antigo (alimentação e outros) continua somando
eq('formato antigo', c.derivar({ '2026-11-01': { uber: 100, km: 50, alim: 30, outros: 10 } })['2026-11-01'].desp, 40);
eq('config antiga', c.normCfg({ aluguel: 700, kmLimite: 1500, precoComb: 6, consumo: 12, alimDia: 30 }).consumoGas, 12);

// rateio de um período
const ra = c.ratear(1000, 3, 2); eq('rateio soma', ra[0] + ra[1] + ra[2], 1000, 1e-9); eq('rateio parte', ra[0], 333.33, 1e-9); eq('rateio ultimo', ra[2], 333.34, 1e-9);
eq('rateio km inteiro', c.ratear(1000, 3, 0)[2], 334); eq('rateio um dia', c.ratear(123.45, 1, 2)[0], 123.45, 1e-9);
const r9 = c.ratear(2874.37, 9, 2); eq('rateio 9 dias soma', Math.round(r9.reduce((a, b) => a + b, 0) * 100) / 100, 2874.37, 1e-9);
const De = c.derivar({ '2026-11-18': { uber: 100, km: 50, horas: 5, est: true }, '2026-11-25': { uber: 100, km: 50, horas: 5 } });
eq('dia estimado marcado', De['2026-11-18'].est, true); eq('rateio fora do melhor dia', c.porDiaDaSemana(cfg, ck.v, De)[3].n, 1);

// outras fontes de receita
const Dr = c.derivar({ '2026-11-23': { uber: 300, n99: 100, receitas: [{ nome: 'Particular', valor: 80 }, { nome: 'inDrive', valor: 45.5 }], odoIni: 1000, odoFim: 1200, horas: 10, gastos: [] } });
eq('outras receitas somadas', Dr['2026-11-23'].outras, 125.5);
const rr = c.resultadoDia(cfg, ck.v, Dr['2026-11-23'], c.planoDe(cfg, '2026-11-23'));
eq('faturamento com outras fontes', rr.fat, 525.5); eq('R$/km com outras fontes', rr.rkm, 525.5 / 200); eq('lucro com outras fontes', rr.lucro, 525.5 - 100 - 700 / 6);
eq('semana com outras fontes', c.resultadoSemana(cfg, ck.v, Dr, '2026-11-23').fat, 525.5);
eq('config guarda fontes', c.normCfg({ fontes: [' Particular ', '', 'inDrive'] }).fontes.join('|'), 'Particular|inDrive');
eq('config sem fontes', c.normCfg(null).fontes.length, 0);

// períodos (lotes) para o histórico
const dl = {
  '2026-11-18': { uber: 100, km: 50, est: true }, '2026-11-19': { uber: 100, km: 50, est: true }, '2026-11-21': { uber: 100, km: 52, est: true, gastos: [{ nome: 'Despesas do período', valor: 10 }, { nome: 'Lanche', valor: 7 }] },
  '2026-11-22': { uber: 300, km: 200 },
  '2026-11-27': { uber: 80, km: 40, est: true, lote: 'abc', receitas: [{ nome: 'Particular', valor: 20 }] }, '2026-11-28': { uber: 80, km: 40, est: true, lote: 'abc', receitas: [{ nome: 'Particular', valor: 20.5 }] },
  '2026-12-10': { uber: 90, km: 45, est: true },
};
const ls = c.lotesDe(dl);
eq('lotes: quantidade', ls.length, 3); eq('lote antigo agrupa por proximidade', ls[0].dias.join(','), '2026-11-18,2026-11-19,2026-11-21');
eq('lote com codigo', ls[1].id, 'l:abc'); eq('lote com codigo dias', ls[1].dias.length, 2); eq('lote distante fica separado', ls[2].dias.join(','), '2026-12-10');
const tl = c.totaisLote(dl, ls[0].dias); eq('totais lote uber', tl.uber, 300); eq('totais lote km', tl.km, 152); eq('totais lote despesas do periodo', tl.desp, 10);
eq('totais lote receitas', c.totaisLote(dl, ls[1].dias).rec.Particular, 40.5); eq('diffDias', c.diffDias('2026-11-28', '2026-12-01'), 3);

// saldo da operação
const op1 = c.resultadoOperacao(cfg, ck.v, D, '2026-11-27');
eq('operacao: semanas', op1.semanas.length, 1); eq('operacao: faturado', op1.fat, 1580); eq('operacao: aluguel', op1.alug, 700);
eq('operacao: combustivel', op1.comb, 495); eq('operacao: despesas', op1.desp, 82); eq('operacao: gasto', op1.gasto, 1277); eq('operacao: saldo = sobra da semana', op1.saldo, 303);
eq('operacao: inicio', op1.inicio, '2026-11-23');
const op2 = c.resultadoOperacao(cfg, ck.v, D, '2026-12-08');
eq('operacao: semanas sem lancamento contam aluguel', op2.semanas.length, 3); eq('operacao: aluguel de 3 semanas', op2.alug, 2100); eq('operacao: saldo 3 semanas', op2.saldo, 303 - 1400);
eq('operacao: com caucao', c.resultadoOperacao(Object.assign({}, cfg, { invest: 500 }), ck.v, D, '2026-11-27').saldo, -197);
const op0 = c.resultadoOperacao(cfg, ck.v, {}, '2026-11-27'); eq('operacao vazia: saldo', op0.saldo, 0); eq('operacao vazia: inicio', op0.inicio, null);
eq('operacao: soma das semanas', op2.semanas.reduce((a, s) => a + s.lucro, 0), op2.saldo);

// ocorrências: dia parado (manutenção) e dia com rendimento menor (imprevisto)
const Do = c.derivar({
  '2026-12-01': { uber: 300, n99: 100, km: 200, horas: 10, gastos: [] },
  '2026-12-02': { oc: { tipo: 'Manutenção', parado: true, nota: 'Troca de embreagem' }, gastos: [{ nome: 'Guincho', valor: 150 }] },
  '2026-12-03': { uber: 200, n99: 0, km: 120, horas: 6, oc: { tipo: 'Imprevisto', parado: false, horas: 3, nota: 'Pneu furado' }, gastos: [] },
});
eq('dia parado nao e dia trabalhado', Do['2026-12-02'].ativo, false); eq('dia parado marcado', Do['2026-12-02'].parado, true); eq('dia parcial e trabalhado', Do['2026-12-03'].ativo, true);
const wo = c.resultadoSemana(cfg, ck.v, Do, '2026-11-30');
eq('semana: dias trabalhados sem o parado', wo.n, 2); eq('semana: parados', wo.parados, 1); eq('semana: ocorrencias', wo.ocs, 2); eq('semana: despesa do dia parado conta', wo.desp, 150);
const mo = c.resultadoMes(cfg, ck.v, Do, 2026, 12, '2026-12-07');
eq('mes: ocorrencias listadas', mo.ocorrencias.length, 2); eq('mes: faturamento medio por dia trabalhado', mo.fatDia, 300); eq('mes: perda estimada', mo.perda, 300 + 3 * (600 / 16));
eq('melhor dia ignora o parado', c.porDiaDaSemana(cfg, ck.v, Do)[3].n, 0); eq('operacao: parados', c.resultadoOperacao(cfg, ck.v, Do, '2026-12-07').parados, 1);
eq('dia sem ocorrencia', c.derivar({ '2026-12-01': { uber: 1 } })['2026-12-01'].oc, null);

console.log(fails ? fails + ' FALHAS' : 'TODAS AS CONTAS CONFEREM');

// harness para o navegador: página + armazenamento e leitura de imagem simulados
if (harnessPath) {
  const mock = `<script>
(function(){
  let store={};try{store=JSON.parse(sessionStorage.getItem('mockstore')||'{}')}catch(e){}
  const subs=[],meta={fromCache:false,hasPendingWrites:false};
  const clone=o=>JSON.parse(JSON.stringify(o));
  const persist=()=>{try{sessionStorage.setItem('mockstore',JSON.stringify(store))}catch(e){}};
  function docSnap(p){const ex=Object.prototype.hasOwnProperty.call(store,p);return {id:p.split('/').pop(),exists:ex,data:()=>ex?store[p]:undefined,metadata:meta}}
  function notify(){subs.slice().forEach(f=>f())}
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const db={
    doc(p){return {id:p.split('/').pop(),path:p,async get(){return docSnap(p)},
      async set(d){store[p]=Object.freeze(clone(d));persist();notify();await wait(30)},
      async delete(){delete store[p];persist();notify();await wait(30)},
      onSnapshot(next){const f=()=>next(docSnap(p));subs.push(f);setTimeout(f,60);return()=>{}}}},
    collection(c){const q={path:c,limit(){return q},doc(id){return db.doc(c+'/'+id)},
      onSnapshot(next){const f=()=>{const n=c.split('/').length+1;const docs=Object.keys(store).filter(k=>k.indexOf(c+'/')===0&&k.split('/').length===n).sort().map(docSnap);next({docs:docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:meta})};subs.push(f);setTimeout(f,80);return()=>{}}};return q}
  };
  const sample=Object.assign(async()=>({text:'x',truncated:false}),{
    async json(input,opts){window.__sampleCalls=(window.__sampleCalls||[]).concat([{chars:String(input).length,n:(opts&&opts.images&&opts.images.length)||0}]);await wait(200);
      if(window.__sampleError)throw window.__sampleError;
      return window.__sampleReply||[{app:'uber',ganhos:312.45,corridas:18,horas:8.5,periodo:'dia',data:null},{app:'99',ganhos:104,corridas:5,horas:7.2,periodo:'dia',data:null}]},
    async limits(){return {maxPromptBytes:262144,images:{maxCount:4,maxInputBytes:20971520,mediaTypes:['image/jpeg','image/png','image/webp','image/gif']}}}
  });
  window.__store=store;
  window.claude={use:async n=>n==='db'?db:n==='sample'?sample:null};
})();
<\/script>`;
  const skel = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';
  fs.writeFileSync(harnessPath, skel + mock + h + '</body></html>');
  fs.writeFileSync(harnessPath.replace(/index\.html$/, 'local.html'), skel + h + '</body></html>'); // sem window.claude: modo só neste aparelho
  console.log('harness escrito em', harnessPath);
}
