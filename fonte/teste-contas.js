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

// aluguel informado por semana (a locadora cobrou diferente do plano)
const cfgA = c.normCfg(Object.assign({}, cfg, { alugSem: { '2026-11-23': 760 } }));
eq('aluguel informado na semana', c.planoDe(cfgA, '2026-11-23').aluguel, 760); eq('aluguel informado: marca ajustado', c.planoDe(cfgA, '2026-11-23').ajustado, true);
eq('aluguel informado: guarda o do plano', c.planoDe(cfgA, '2026-11-23').aluguelPlano, 700); eq('outras semanas seguem o plano', c.planoDe(cfgA, '2026-11-30').aluguel, 700);
eq('semana sem valor informado nao e ajustada', c.planoDe(cfgA, '2026-11-30').ajustado, false);
eq('semana com aluguel informado: lucro', c.resultadoSemana(cfgA, ck.v, D, '2026-11-23').lucro, 303 - 60);
eq('dia com aluguel informado', c.resultadoDia(cfgA, ck.v, D['2026-11-23'], c.planoDe(cfgA, '2026-11-23')).alug, 760 / 6);
eq('operacao com aluguel informado', c.resultadoOperacao(cfgA, ck.v, D, '2026-11-27').saldo, 243);
eq('mes com aluguel informado', c.resultadoMes(cfgA, ck.v, D, 2026, 11, '2026-11-27').alug, 760 / 7 * 5);
eq('aluguel zero informado vale', c.planoDe(c.normCfg(Object.assign({}, cfg, { alugSem: { '2026-11-23': 0 } })), '2026-11-23').aluguel, 0);
eq('aluguel informado com a semana deslocada', c.planoDe(cfgA, '2026-11-18').aluguel, 760); eq('aluguel informado fora da semana', c.planoDe(cfgA, '2026-11-16').aluguel, 700);
const cfgHA = c.normCfg(Object.assign({}, cfgH, { alugSem: { '2026-11-16': 650 } }));
eq('historico de plano + aluguel informado', c.planoDe(cfgHA, '2026-11-16').aluguel, 650); eq('historico de plano mantem o limite', c.planoDe(cfgHA, '2026-11-16').kmLimite, 1200);
eq('historico de plano: valor do plano antigo', c.planoDe(cfgHA, '2026-11-16').aluguelPlano, 600);
eq('minimos com aluguel da semana', c.minimos(cfg, ck.v, 760).receitaNec, m.receitaNec + 60); eq('minimos sem aluguel informado', c.minimos(cfg, ck.v).aluguel, 700);
eq('config antiga sem alugSem', Object.keys(c.normCfg({ aluguel: 700 }).alugSem).length, 0); eq('alugSem invalido vira vazio', Object.keys(c.normCfg({ alugSem: [1, 2] }).alugSem).length, 0);

// hodômetro atual
eq('hodometro: ultimo registro', c.odometroAtual(dias), 45990);
eq('hodometro: soma km a mao depois', c.odometroAtual(Object.assign({}, dias, { '2026-11-27': { km: 150 } })), 46140);
eq('hodometro: sem registro', c.odometroAtual({ '2026-11-27': { km: 150 } }), 0);
eq('hodometro: leitura digitada depois', c.odometroAtual(dias, { km: 46300, em: '2026-11-27' }), 46300);
eq('hodometro: leitura digitada menor nao reduz', c.odometroAtual(dias, { km: 45000, em: '2026-11-27' }), 45990);
eq('hodometro: leitura antiga, registros depois valem', c.odometroAtual(dias, { km: 45100, em: '2026-11-23' }), 45990);
eq('hodometro: leitura digitada sem lancamentos', c.odometroAtual({}, { km: 30000, em: '2026-11-27' }), 30000);
eq('hodometro: leitura digitada + km a mao depois', c.odometroAtual({ '2026-11-28': { km: 120 } }, { km: 30000, em: '2026-11-27' }), 30120);
eq('config guarda a leitura do hodometro', c.normCfg({ odo: { km: 30000, em: '2026-11-27' } }).odo.km, 30000); eq('config sem leitura', c.normCfg({ odo: { km: 0 } }).odo, null);
// carro trocado: a leitura confirmada vale mesmo sendo menor que a dos lançamentos
const baseZ = { km: 12000, em: '2026-11-27', zera: true };
eq('hodometro: carro trocado, leitura menor vale', c.odometroAtual(dias, baseZ), 12000);
eq('hodometro: carro trocado + km a mao depois', c.odometroAtual(Object.assign({}, dias, { '2026-11-28': { km: 100 } }), baseZ), 12100);
eq('hodometro: carro trocado + registro depois', c.odometroAtual(Object.assign({}, dias, { '2026-11-28': { odoIni: 12000, odoFim: 12180 } }), baseZ), 12180);
eq('hodometro: carro trocado, leitura da vespera + registro de hoje', c.odometroAtual(Object.assign({}, dias, { '2026-11-28': { odoIni: 12000, odoFim: 12180 } }), { km: 12000, em: '2026-11-27', zera: true }), 12180);
eq('hodometro: leitura da vespera + km a mao de hoje', c.odometroAtual(Object.assign({}, dias, { '2026-11-28': { km: 180 } }), { km: 46300, em: '2026-11-27' }), 46480);
eq('config guarda carro trocado', c.normCfg({ odo: { km: 12000, em: '2026-11-27', zera: true } }).odo.zera, true);
eq('manutencao com carro trocado pede refazer', c.manutencoes(c.normCfg({ manut: [{ nome: 'Óleo', cada: 10000, feitoKm: 40000 }] }), 12000)[0].st, 'troca');

// manutenção preventiva por km
const cfgM = c.normCfg(Object.assign({}, cfg, { manut: [{ nome: 'Troca de óleo', cada: 10000, feitoKm: 40000 }, { nome: 'Revisão', cada: 10000, feitoKm: 36500 },
  { nome: 'Pneus', cada: 10000, feitoKm: 35000 }, { nome: 'Filtro', cada: 5000, feitoKm: 90000 }] }));
const mt = c.manutencoes(cfgM, 45990);
eq('manutencao em dia', mt[0].st, 'ok'); eq('manutencao: falta', mt[0].falta, 4010); eq('manutencao: progresso', mt[0].pct, 0.599);
eq('manutencao perto', mt[1].st, 'perto'); eq('manutencao perto: falta', mt[1].falta, 510);
eq('manutencao vencida', mt[2].st, 'vencida'); eq('manutencao vencida: passou', mt[2].falta, -990); eq('manutencao vencida: barra cheia', mt[2].pct, 1);
eq('manutencao: carro trocado', mt[3].st, 'troca'); eq('manutencao sem hodometro', c.manutencoes(cfgM, 0)[0].st, 'sem');
eq('config antiga sem manutencao', c.normCfg({ aluguel: 700 }).manut.length, 0);

// reserva do aluguel
const rs = c.reservaAluguel(cfg, D, '2026-11-27');
eq('reserva: vence na virada da semana', rs.vence, '2026-11-30'); eq('reserva: faltam dias', rs.faltam, 3); eq('reserva: valor', rs.valor, 700);
eq('reserva: por dia trabalhado', rs.porDia, 700 / 6); eq('reserva: dias trabalhados', rs.trabalhados, 4); eq('reserva: deveria ter', rs.deveria, 700 / 6 * 4);
eq('reserva: vence hoje', c.reservaAluguel(cfg, D, '2026-11-23').venceHoje, true); eq('reserva: nao vence hoje', rs.venceHoje, false);
eq('reserva: usa o aluguel informado da proxima semana', c.reservaAluguel(c.normCfg(Object.assign({}, cfg, { alugSem: { '2026-11-30': 820 } })), D, '2026-11-27').valor, 820);
eq('reserva: teto no valor', c.reservaAluguel(Object.assign({}, cfg, { diasSem: 3 }), D, '2026-11-27').deveria, 700);

// consumo real pelos litros abastecidos
const dc = {
  '2026-12-01': { uber: 300, km: 250, abast: 180, abastL: 30 },
  '2026-12-02': { uber: 300, km: 240 },
  '2026-12-03': { uber: 300, km: 260, abast: 240, abastL: 40 },
  '2026-12-04': { uber: 300, km: 220, abast: 110, abastL: 20 },
};
// cada abastecimento é medido pelo que o carro rodou depois dele: os 30 L renderam 500 km (dias 2 e 3) e os 40 L, 220 km (dia 4)
const cr = c.consumoReal(c.derivar(dc)).gasolina;
eq('consumo real: km/L', cr.kmL, 720 / 70); eq('consumo real: km', cr.km, 720); eq('consumo real: litros', cr.litros, 70); eq('consumo real: abastecimentos', cr.n, 3); eq('consumo real: trechos', cr.trechos, 2);
eq('consumo real: preco medio do litro', cr.precoMedio, 530 / 90); eq('consumo real: custo por km', cr.custoKm, 530 / 90 / (720 / 70));
eq('consumo real: lancamento antigo com litros e sem marca vale como gasolina', c.consumoReal(c.derivar(dc)).etanol.n, 0);
eq('consumo real: com o plano no etanol, o lancamento antigo vale como etanol', c.consumoReal(c.derivar(dc), 'etanol').etanol.kmL, 720 / 70);
eq('consumo real: um abastecimento nao basta', c.consumoReal(c.derivar({ '2026-12-01': { km: 300, abast: 100, abastL: 20 } })).gasolina.ok, false);
const crA = c.consumoReal(c.derivar(dc)).aberto;
eq('consumo real: o ultimo abastecimento fica em aberto', crA.id, '2026-12-04'); eq('consumo real: em aberto, litros', crA.q, 20); eq('consumo real: em aberto, km rodados', crA.km, 0);
const cq = c.consumoReal(c.derivar(Object.assign({}, dc, { '2026-12-02': { uber: 300, km: 240, abast: 100 } }))).gasolina;
eq('consumo real: abastecimento sem litros encerra o trecho anterior', cq.km, 460); eq('consumo real: e nao abre um trecho novo', cq.trechos, 2); eq('consumo real: litros dos trechos que valem', cq.litros, 70);
const dt = {}; [[1, 25], [2, 25], [3, 25], [4, 25], [5, 32], [6, 30]].forEach(x => { dt['2026-12-0' + x[0]] = { km: 300, abast: x[1] * 6, abastL: x[1] }; });
const ct = c.consumoReal(c.derivar(dt)).gasolina;
eq('consumo: trechos', ct.trechos, 5); eq('consumo: media anterior', ct.anterior, 12); eq('consumo: media recente', ct.recente, 600 / 57); eq('consumo piorou', ct.piorou, true); eq('consumo: medida firme', ct.firme, true);
const dp = {}; [[1, 8], [2, 8], [3, 8], [4, 8], [5, 12], [6, 12]].forEach(x => { dp['2026-12-0' + x[0]] = { km: 100, abast: x[1] * 6, abastL: x[1] }; });
const cp = c.consumoReal(c.derivar(dp)).gasolina;
eq('consumo: trechos curtos tem media', cp.recente, 200 / 20); eq('consumo: trechos curtos nao acusam piora', cp.piorou, false);

// gasolina e etanol no mesmo tanque: cada abastecimento leva a marca do combustível, e cada combustível tem o seu consumo
const dm = {
  '2026-12-01': { km: 180, abast: 120, abastL: 30, abastT: 'etanol' },
  '2026-12-02': { km: 110 },
  '2026-12-03': { km: 100, abast: 150, abastL: 25, abastT: 'gasolina' },
  '2026-12-04': { km: 130 },
  '2026-12-05': { km: 120, abast: 120, abastL: 20, abastT: 'gasolina' },
  '2026-12-06': { km: 100 },
  '2026-12-07': { km: 100, abast: 112, abastL: 28, abastT: 'etanol' },
  '2026-12-08': { km: 98 },
  '2026-12-09': { km: 98, abast: 120, abastL: 30, abastT: 'etanol' },
  '2026-12-10': { km: 105 },
  '2026-12-11': { km: 105, abast: 150, abastL: 25, abastT: 'gasolina' },
  '2026-12-12': { km: 125 },
  '2026-12-13': { km: 125, abast: 132, abastL: 22, abastT: 'gasolina' },
};
const DM = c.derivar(dm), RM = c.consumoReal(DM, 'gasolina');
eq('dois combustiveis: etanol em km/L', RM.etanol.kmL, 7); eq('dois combustiveis: km do etanol', RM.etanol.km, 616); eq('dois combustiveis: litros do etanol', RM.etanol.litros, 88); eq('dois combustiveis: trechos do etanol', RM.etanol.trechos, 3);
eq('dois combustiveis: gasolina em km/L', RM.gasolina.kmL, 10); eq('dois combustiveis: km da gasolina', RM.gasolina.km, 700); eq('dois combustiveis: litros da gasolina', RM.gasolina.litros, 70);
eq('dois combustiveis: preco medio do etanol', RM.etanol.precoMedio, 4); eq('dois combustiveis: preco medio da gasolina', RM.gasolina.precoMedio, 6);
eq('dois combustiveis: custo por km no etanol', RM.etanol.custoKm, 4 / 7); eq('dois combustiveis: custo por km na gasolina', RM.gasolina.custoKm, 0.6);
eq('dois combustiveis: medidas firmes', RM.etanol.firme && RM.gasolina.firme, true); eq('dois combustiveis: sem GNV', RM.gnv.n, 0);
eq('dois combustiveis: lista de trechos', RM.lista.length, 6); eq('dois combustiveis: o trecho leva o combustivel do abastecimento que o abriu', RM.lista[0].t, 'etanol'); eq('dois combustiveis: km do primeiro trecho', RM.lista[0].km, 210);
eq('dois combustiveis: em aberto', RM.aberto.t + ' ' + RM.aberto.q, 'gasolina 22');
eq('abastecimento: combustivel marcado no dia', DM['2026-12-07'].abastT, 'etanol'); eq('abastecimento: dia antigo sem marca', D['2026-11-23'].abastT, '');
eq('abastecimento: marca desconhecida e ignorada', c.derivar({ '2026-12-01': { km: 10, abast: 50, abastT: 'diesel' } })['2026-12-01'].abastT, '');
eq('tipo do abastecimento: o marcado', c.tipoAbast({ abast: 50, abastT: 'etanol' }, 'gasolina'), 'etanol'); eq('tipo: antigo com litros, no plano a GNV, e liquido', c.tipoAbast({ abast: 50, abastL: 10 }, 'gnv'), 'gasolina');
eq('tipo: antigo so com o valor segue o plano', c.tipoAbast({ abast: 50 }, 'gnv'), 'gnv'); eq('tipo: antigo com litros no plano a etanol', c.tipoAbast({ abast: 50, abastL: 10 }, 'etanol'), 'etanol');
// consumo que vale nas contas: o medido, quando a medida é firme e não foge do razoável; senão o do plano
const flex = c.normCfg(Object.assign({}, cfg, { consumoGas: 12, consumoEta: 0, combTipo: 'gasolina', precoComb: 6 }));
const uso = c.consumosEmUso(flex, RM);
eq('em uso: gasolina medida', uso.g, 10); eq('em uso: etanol medido', uso.e, 7); eq('em uso: marcas de medido', uso.medido.g && uso.medido.e && !uso.medido.n, true);
eq('em uso: sem medida vale o plano', c.consumosEmUso(flex, c.consumoReal(D, 'gasolina')).g, 12); eq('em uso: sem medida, etanol pela regra dos 70%', c.consumosEmUso(flex, c.consumoReal(D, 'gasolina')).e, 8.4);
const usoLonge = c.consumosEmUso(c.normCfg(Object.assign({}, flex, { consumoGas: 30 })), RM);
eq('em uso: medida muito longe do plano nao vale', usoLonge.g, 30); eq('em uso: marca de longe do plano', usoLonge.longe.g, true); eq('em uso: longe do plano nao e medido', usoLonge.medido.g, false);
const soGas = c.consumoReal(c.derivar(dt), 'gasolina');
eq('em uso: etanol sem medida acompanha a gasolina medida', c.consumosEmUso(flex, soGas).e, soGas.gasolina.kmL * 0.7);
eq('em uso: etanol informado no plano continua valendo', c.consumosEmUso(c.normCfg(Object.assign({}, flex, { consumoEta: 9 })), soGas).e, 9);
eq('em uso: medida ainda fraca nao vale', c.consumosEmUso(flex, c.consumoReal(c.derivar(dc), 'gasolina')).medido.g, false);
eq('custo por km estimado com o consumo medido', c.custoKm(flex, DM).v, 0.6); eq('custo por km: marca de medido', c.custoKm(flex, DM).medido, true); eq('custo por km sem medida: consumo do plano', c.custoKm(flex, D).medido, false);
const cmpM = c.compararCombustivel(flex, 4, 6, 0, uso);
eq('comparar com o consumo medido: etanol', cmpM.cE, 4 / 7); eq('comparar com o consumo medido: gasolina', cmpM.cG, 0.6); eq('comparar com o consumo medido: melhor', cmpM.melhor, 'etanol'); eq('comparar com o consumo medido: ate quanto compensa', cmpM.limite, 0.7);
eq('comparar sem passar o consumo em uso: o do plano', c.compararCombustivel(flex, 4, 6, 0).cG, 0.5);
eq('litros do dia', c.derivar({ '2026-12-01': { km: 10, abast: 100, abastL: 17.5 } })['2026-12-01'].abastL, 17.5); eq('dia antigo sem litros', D['2026-11-23'].abastL, 0);

// fechamento do mês
const Df = c.derivar(Object.assign({}, dias, {
  '2026-12-01': { uber: 400, n99: 100, odoIni: 46000, odoFim: 46260, horas: 10, gastos: [] },
  '2026-12-02': { uber: 200, n99: 50, odoIni: 46260, odoFim: 46480, horas: 9, gastos: [{ nome: 'Lanche', valor: 20 }] },
  '2026-12-03': { oc: { tipo: 'Manutenção', parado: true, nota: '' }, gastos: [] },
}));
const fm = c.fechamentoMes(cfg, ck.v, Df, 2026, 12, '2026-12-07');
eq('fechamento: mes', fm.atual.fat, 750); eq('fechamento: tem mes anterior', fm.temAnterior, true); eq('fechamento: mes anterior', fm.anterior.fat, 1580);
eq('fechamento: melhor dia', fm.melhorDia.id, '2026-12-01'); eq('fechamento: pior dia', fm.piorDia.id, '2026-12-02');
eq('fechamento: semanas do mes', fm.semanas.length, 1); eq('fechamento: semana', fm.semanas[0].inicio, '2026-11-30');
eq('fechamento: janeiro olha dezembro', c.fechamentoMes(cfg, ck.v, Df, 2027, 1, '2027-01-05').anterior.fat, 750);
eq('fechamento: sem mes anterior', c.fechamentoMes(cfg, ck.v, D, 2026, 11, '2026-11-27').temAnterior, false);
eq('fechamento: dias estimados fora dos destaques', c.fechamentoMes(cfg, ck.v, De, 2026, 11, '2026-11-27').melhorDia.id, '2026-11-25');

// evolução: saldo acumulado e rendimento por semana
eq('evolucao: acumulado da ultima semana = saldo', op2.semanas[op2.semanas.length - 1].acum, op2.saldo); eq('evolucao: acumulado da primeira semana', op2.semanas[0].acum, 303);
eq('evolucao: acumulado desconta o gasto inicial', c.resultadoOperacao(Object.assign({}, cfg, { invest: 500 }), ck.v, D, '2026-12-08').semanas[0].acum, -197);
eq('evolucao: R$/km da semana', op1.semanas[0].rkm, 1580 / 960); eq('evolucao: semana sem lancamento', op2.semanas[1].rkm, 0);

// modalidades do carro: alugado com limite, alugado com km livre, próprio ou financiado
const baseL = { precoComb: 6, consumoGas: 12, combTipo: 'gasolina', metaMensal: 4000, diasSem: 6, horasDia: 10, aprov: 70, inicioSem: 1 };
const livre = c.normCfg(Object.assign({}, baseL, { tipo: 'livre', aluguel: 900, kmLimite: 1500, kmExced: 0.5, kmPlan: 1800, deslDia: 40 }));
eq('km livre: sem limite', livre.kmLimite, 0); eq('km livre: sem excedente', livre.kmExced, 0); eq('km livre: plano completo', c.cfgOk(livre), true);
eq('km livre sem os km da semana: incompleto', c.cfgOk(c.normCfg(Object.assign({}, baseL, { tipo: 'livre', aluguel: 900 }))), false);
eq('km livre sem aluguel: incompleto', c.cfgOk(c.normCfg(Object.assign({}, baseL, { tipo: 'livre', kmPlan: 1800 }))), false);
eq('plano antigo sem modalidade: com limite', c.normCfg({ aluguel: 700, kmLimite: 1500 }).tipo, 'lim');
eq('plano antigo sem modalidade: limite mantido', c.normCfg({ aluguel: 700, kmLimite: 1500 }).kmLimite, 1500);
eq('plano com limite sem o limite: incompleto', c.cfgOk(c.normCfg(Object.assign({}, baseL, { aluguel: 700, kmLimite: 0 }))), false);
const proprio = c.normCfg(Object.assign({}, baseL, { tipo: 'proprio', aluguel: 123, kmLimite: 1500, kmExced: 0.5, parcela: 1300, seguro: 250, ipva: 2600, manutMes: 300, kmPlan: 1200 }));
eq('carro proprio: custo fixo por semana', proprio.aluguel, 476.92); eq('carro proprio: sem limite', proprio.kmLimite, 0); eq('carro proprio: plano completo', c.cfgOk(proprio), true);
eq('carro proprio quitado: completo sem custo fixo', c.cfgOk(c.normCfg(Object.assign({}, baseL, { tipo: 'proprio', kmPlan: 1200 }))), true);
eq('carro proprio sem os km da semana: incompleto', c.cfgOk(c.normCfg(Object.assign({}, baseL, { tipo: 'proprio', parcela: 1300 }))), false);
eq('custo fixo: so o IPVA do ano', c.custoFixoSemana({ ipva: 2600 }), 50); eq('custo fixo: nada informado', c.custoFixoSemana({}), 0);
eq('plano da semana: modalidade', c.planoDe(proprio, '2026-12-07').tipo, 'proprio'); eq('plano da semana: custo fixo no lugar do aluguel', c.planoDe(proprio, '2026-12-07').aluguel, 476.92);
const trocou = c.normCfg(Object.assign({}, baseL, { tipo: 'livre', aluguel: 900, kmPlan: 1800, planoHist: [{ ate: '2026-12-06', aluguel: 700, kmLimite: 1500, kmExced: 0.5 }] }));
eq('troca de plano: semana antiga com limite', c.planoDe(trocou, '2026-11-30').kmLimite, 1500); eq('troca de plano: semana antiga, modalidade', c.planoDe(trocou, '2026-11-30').tipo, 'lim');
eq('troca de plano: semana nova sem limite', c.planoDe(trocou, '2026-12-07').kmLimite, 0); eq('troca de plano: semana nova, modalidade', c.planoDe(trocou, '2026-12-07').tipo, 'livre');
eq('troca de plano: semana antiga cobra excedente', c.resultadoSemana(trocou, 0.5, c.derivar({ '2026-11-30': { uber: 100, km: 1600 } }), '2026-11-30').custoExc, 50);
eq('troca de plano: semana nova nao cobra excedente', c.resultadoSemana(trocou, 0.5, c.derivar({ '2026-12-07': { uber: 100, km: 2600 } }), '2026-12-07').custoExc, 0);

// deslocamento de casa até a área de trabalho: sai dos km de trabalho e entra como despesa
const diasD = {
  '2026-12-07': { uber: 300, n99: 100, odoIni: 50000, odoFim: 50226, horas: 9, desl: 46, gastos: [] },
  '2026-12-08': { uber: 200, n99: 0, km: 150, horas: 7, desl: 46, gastos: [] },
  '2026-12-09': { uber: 50, n99: 0, km: 30, horas: 1, desl: 46, gastos: [] },
  '2026-12-10': { uber: 100, n99: 0, km: 120, horas: 4, gastos: [] },
};
const DD = c.derivar(diasD);
eq('deslocamento: km de trabalho pelo hodometro', DD['2026-12-07'].km, 180); eq('deslocamento: km do dia', DD['2026-12-07'].desl, 46); eq('deslocamento: total do dia nao muda', DD['2026-12-07'].kmTot, 226);
eq('deslocamento: km de trabalho no km digitado', DD['2026-12-08'].km, 104); eq('deslocamento: total no km digitado', DD['2026-12-08'].kmTot, 150);
eq('deslocamento maior que o dia: limitado aos km do dia', DD['2026-12-09'].desl, 30); eq('deslocamento maior que o dia: sem km de trabalho', DD['2026-12-09'].km, 0);
eq('dia sem deslocamento informado', DD['2026-12-10'].desl, 0); eq('dia sem deslocamento: todos os km sao de trabalho', DD['2026-12-10'].km, 120);
const rdD = c.resultadoDia(livre, 0.5, DD['2026-12-07'], c.planoDe(livre, '2026-12-07'));
eq('deslocamento: combustivel no turno', rdD.comb, 90); eq('deslocamento: custo do deslocamento', rdD.combDesl, 23); eq('deslocamento: sobra do dia', rdD.lucro, 137); eq('deslocamento: R$/km so do trabalho', rdD.rkm, 400 / 180);
const semDesl = c.derivar({ '2026-12-07': { uber: 300, n99: 100, odoIni: 50000, odoFim: 50226, horas: 9, gastos: [] } });
eq('deslocamento nao muda a sobra do dia', c.resultadoDia(livre, 0.5, semDesl['2026-12-07'], c.planoDe(livre, '2026-12-07')).lucro, 137);
const wL = c.resultadoSemana(livre, 0.5, DD, '2026-12-07');
eq('semana km livre: km de trabalho', wL.km, 404); eq('semana km livre: deslocamento', wL.desl, 122); eq('semana km livre: km total', wL.kmTot, 526);
eq('semana km livre: sem excedente', wL.custoExc, 0); eq('semana km livre: sem limite', wL.semLimite, true); eq('semana km livre: sobra', wL.lucro, -413);
eq('semana km livre: km que faltam do planejado', wL.kmRest, 1274); eq('semana km livre: precisa por km', wL.precisaKm, (4000 * 12 / 52 + 413) / 1274 + 0.5);
eq('semana com limite: marcada como com limite', w.semLimite, false);
const limD = c.normCfg(Object.assign({}, baseL, { aluguel: 700, kmLimite: 500, kmExced: 0.5, kmPlan: 500, deslDia: 46 }));
const wLim = c.resultadoSemana(limD, 0.5, DD, '2026-12-07');
eq('semana com limite: deslocamento conta no limite', wLim.kmExc, 26); eq('semana com limite: excedente', wLim.custoExc, 13);
const mL = c.minimos(livre, 0.5);
eq('minimos km livre: sem excedente', mL.custoExc, 0); eq('minimos: km de deslocamento na semana', mL.kmDesl, 240); eq('minimos: km de trabalho', mL.kmTrab, 1560);
eq('minimos: custo do deslocamento', mL.combDesl, 120); eq('minimos km livre: receita necessaria', mL.receitaNec, 900 + 4000 * 12 / 52 + 900);
eq('minimos km livre: por km de trabalho', mL.porKm, (1800 + 4000 * 12 / 52) / 1560); eq('minimos km livre: km a mais so paga o combustivel', mL.kmExtraMin, 0.5); eq('minimos km livre: sem limite', mL.semLimite, true);
eq('minimos sem deslocamento: como antes', m.kmDesl, 0); eq('minimos com limite: marcado', m.semLimite, false);
const oL = c.orcamentoDia(livre, 0.5, DD, '2026-12-11');
eq('orcamento km livre: dias restantes', oL.diasRest, 2); eq('orcamento km livre: faturar', oL.fat, (4000 * 12 / 52 + 413 + 637) / 2); eq('orcamento km livre: km', oL.km, 637);
const opL = c.resultadoOperacao(livre, 0.5, DD, '2026-12-11');
eq('operacao: combustivel sem o deslocamento', opL.comb, 202); eq('operacao: custo do deslocamento', opL.combDesl, 61); eq('operacao: km de deslocamento', opL.desl, 122);
eq('operacao: km total', opL.km, 526); eq('operacao: gasto', opL.gasto, 1163); eq('operacao: saldo', opL.saldo, -413);
const rmL = c.resultadoMes(livre, 0.5, DD, 2026, 12, '2026-12-11');
eq('mes: custo do deslocamento', rmL.combDesl, 61); eq('mes: sobra desconta o deslocamento', rmL.lucro, 750 - 202 - 61 - 900 / 7 * 5);
const cpL = c.compararPlanos(livre, 0.5, 1800, 2).filter(p => p.atual)[0];
eq('comparar planos: km livre sem excedente', cpL.exc, 0); eq('comparar planos: sobra com deslocamento', cpL.sobra, 1320);

// tempo do trajeto de casa até a área de trabalho: não é hora online; mostra quanto rende a hora contando o trajeto
const diasT = {
  '2026-12-07': { uber: 300, n99: 100, km: 226, horas: 9, desl: 46, deslMin: 80, gastos: [] },
  '2026-12-08': { uber: 200, n99: 0, km: 150, horas: 7, deslMin: 60, gastos: [] },
  '2026-12-09': { uber: 100, n99: 0, km: 100, horas: 4, gastos: [] },
};
const DT = c.derivar(diasT);
eq('tempo do trajeto: horas do dia', DT['2026-12-07'].deslH, 80 / 60); eq('dia sem tempo do trajeto', DT['2026-12-09'].deslH, 0);
const rT = c.resultadoDia(livre, 0.5, DT['2026-12-07'], c.planoDe(livre, '2026-12-07'));
eq('tempo do trajeto: R$/hora online nao muda', rT.rh, 400 / 9); eq('tempo do trajeto: R$/hora com o trajeto', rT.rhDesl, 400 / (9 + 80 / 60));
eq('tempo do trajeto nao muda a sobra do dia', rT.lucro, 400 - 90 - 23 - 150);
const wT = c.resultadoSemana(livre, 0.5, DT, '2026-12-07');
eq('semana: horas no trajeto', wT.deslH, 140 / 60); eq('semana: R$/hora com o trajeto', wT.rhDesl, 700 / (20 + 140 / 60)); eq('semana: R$/hora online', wT.rh, 700 / 20);
eq('mes: R$/hora com o trajeto', c.resultadoMes(livre, 0.5, DT, 2026, 12, '2026-12-11').rhDesl, 700 / (20 + 140 / 60));
eq('sem tempo do trajeto: igual ao R$/hora online', w.rhDesl, w.rh);
eq('dia sem horas online: sem R$/hora com o trajeto', c.resultadoDia(livre, 0.5, c.derivar({ '2026-12-07': { uber: 100, km: 50, deslMin: 60 } })['2026-12-07'], c.planoDe(livre, '2026-12-07')).rhDesl, 0);
eq('tempo do trajeto no plano: sem valor vale zero', c.normCfg({}).deslMin, 0); eq('tempo do trajeto no plano: guardado', c.normCfg({ deslMin: 80 }).deslMin, 80);

// GNV: preço por m³, consumo em km por m³ e abastecimento medido em m³
const gnv = c.normCfg(Object.assign({}, baseL, { tipo: 'livre', aluguel: 900, kmPlan: 1800, combTipo: 'gnv', precoComb: 4.5, consumoGnv: 12.5, consumoGas: 0 }));
eq('GNV: combustivel guardado', gnv.combTipo, 'gnv'); eq('GNV: plano completo so com o consumo no GNV', c.cfgOk(gnv), true);
eq('GNV sem o consumo no GNV: incompleto', c.cfgOk(c.normCfg(Object.assign({}, baseL, { aluguel: 700, kmLimite: 1500, combTipo: 'gnv', precoComb: 4.5 }))), false);
eq('GNV: custo por km estimado', c.custoKm(gnv, {}).v, 4.5 / 12.5); eq('combustivel desconhecido vira gasolina', c.normCfg({ combTipo: 'diesel' }).combTipo, 'gasolina');
eq('gasolina sem o consumo na gasolina: incompleto mesmo com GNV informado', c.cfgOk(c.normCfg({ aluguel: 700, kmLimite: 1500, precoComb: 6, consumoGnv: 12 })), false);
const dg = {
  '2026-12-01': { uber: 300, km: 250, abast: 54, abastL: 12, abastT: 'gnv' },
  '2026-12-02': { uber: 300, km: 240, abast: 45, abastL: 10, abastT: 'gnv', abast2: 30 },
  '2026-12-03': { uber: 300, km: 260, abast: 90, abastL: 20, abastT: 'gnv' },
  '2026-12-04': { uber: 300, km: 220, abast: 81, abastL: 18, abastT: 'gnv' },
};
const DG = c.derivar(dg);
eq('GNV: gasto do dia soma o tanque liquido', DG['2026-12-02'].abast, 75); eq('GNV: valor do GNV separado', DG['2026-12-02'].abastP, 45); eq('GNV: abastecimento marcado', DG['2026-12-02'].abastGnv, true);
const RG = c.consumoReal(DG, 'gnv'), crg = RG.gnv;
eq('GNV: consumo real em km por m3', crg.kmL, (240 + 260 + 220) / (12 + 10 + 20)); eq('GNV: preco medio do m3', crg.precoMedio, (54 + 45 + 90 + 81) / 60); eq('GNV: trechos', crg.trechos, 3);
eq('GNV: a gasolina do tanque nao interrompe o trecho', crg.ok, true);
eq('GNV: medidas de GNV nao entram no consumo por litro', RG.gasolina.ok || RG.etanol.ok, false);
eq('litros nao entram no consumo do GNV', c.consumoReal(c.derivar(dc), 'gnv').gnv.ok, false);
const mist = c.consumoReal(c.derivar(Object.assign({}, dg, { '2026-12-03': { uber: 300, km: 260, abast: 180, abastL: 30, abastT: 'gasolina' } })), 'gnv');
eq('GNV: gasolina posta no meio nao interrompe o trecho do gas', mist.gnv.trechos, 2); eq('GNV: o trecho segue ate o proximo abastecimento de gas', mist.gnv.km, 720);
eq('GNV: com o carro no gas, a gasolina nao tem consumo medido', mist.gasolina.trechos, 0);
eq('GNV: custo real por km entra com tudo o que foi gasto', (function () { let km = 0, ab = 0; for (const k in DG) { km += DG[k].kmTot; ab += DG[k].abast; } return ab / km; })(), 300 / 970);
const cmp3 = c.compararCombustivel(c.normCfg({ consumoGas: 12, consumoGnv: 12.5 }), 3.9, 6, 4.5);
eq('comparar: GNV mais barato', cmp3.melhor, 'GNV'); eq('comparar: custo do GNV por km', cmp3.cN, 0.36); eq('comparar: segundo lugar', cmp3.segundo, 'etanol');
eq('comparar: economia contra o segundo', cmp3.dif, 3.9 / 8.4 - 0.36); eq('comparar: etanol contra gasolina continua', cmp3.limite, 0.7);
const cmp2 = c.compararCombustivel(c.normCfg({ consumoGnv: 12.5, consumoGas: 12 }), 0, 6, 4.5);
eq('comparar so gasolina e GNV', cmp2.melhor, 'GNV'); eq('comparar so gasolina e GNV: sem a regra do etanol', cmp2.limite, 0);
eq('comparar sem GNV no carro: preco do GNV e ignorado', c.compararCombustivel(cfg, 3.9, 6, 4.5).cN, 0);
eq('comparar: um preco so nao basta', c.compararCombustivel(c.normCfg({ consumoGnv: 12.5 }), 0, 0, 4.5), null);

// Leitor de ofertas: texto que o Atalho do iPhone lê da tela da Uber e da 99.
// As quatro primeiras amostras seguem leituras de verdade, linha por linha, com os endereços trocados por nomes inventados.
const OF1 = `× Não afeta a TA
MERCADO DA PRAÇA
• Corrida longa
Dinheiro
R$16,20
• Taxa de deslocamento R$1,11
e 4,93 • 419 corridas
• Perfil Premium
• 8min (3,3km)
Rua Um, Bairro Novo, Cidade Alta - RJ o 1
parada(s)
• 22min (9,2km)
Rua Dois
Centro, 651,`;
const OF2corte = `Academia Central
Av. Sete C
Paróquia São Jo
Hospit
Av. Oito
ESCOLA MUNICIPAL DO BAIRRO
Toque para aceitar a corrida
Bairro тиса
R$7,66
R$2,03/km
• R$0,16 incluídos • R$1,55
e Passageiro novo
5min (662m)
Hospital do Bairro`;
const OF2 = OF2corte + '\n• 9min (3,1km)\nRua Três, 120';
const OF3 = `Cidade Baixa c
• UberX
US$22
* 4,96
3 minutos (0.7 km) de distância
Av. Quatro,
Bairro Velho
Viagem de 20 minutos (11.8 km)
R. Cinco, 201 -
Vila Seis, Cidade Baixa - SP,
01234-567,
Brasil
Selecionar`;
const OF4 = `Tocar Atras
Ler Oferta
Morro Azul
Porto
O口
loscoso
Prainha
Vila Nova
ONTE
• Seu Preço
Exclusivo
R$ 25,34
* 5,00 +R$ 5,75 incluído
1 min (0.2 km) de distância
R. Nove, Centro (Porto)
Viagem de 14 minutos (6.1 km)
Avenida Dez, 200 -`;
const PO = { k: m.porKmOferta, m: m.porMinOferta, c: ck.v };
const oferta = (nome, txt, exp) => { const o = c.lerOferta(txt), a = c.avaliarOferta(o, PO); for (const k in exp) eq('oferta ' + nome + ': ' + k, k in o ? o[k] : a[k], exp[k]); return a; };
const a1 = oferta('99 corrida longa', OF1, { ok: true, valor: 16.2, km: 12.5, min: 30, nota: 4.93, corridas: 419, paradas: 1, novo: false, duvida: false, rkm: 1.296, rh: 32.4, lucro: 9.95, minimo: 12.5 * m.porKmOferta, nivel: 'abaixo' });
const sp = s => s.replace(/[^\S\n]/g, ' '); // no aviso, o espaço dentro de cada pedaço é o que não quebra a linha: aqui ele vira espaço comum para comparar
eq('oferta 99: primeira linha do aviso', sp(a1.aviso).split('\n')[0], '🔴 ABAIXO · R$ 1,30/km · R$ 32/h');
eq('oferta 99: segunda linha do aviso', sp(a1.aviso).split('\n')[1], 'R$ 16,20 · 12,5 km · 30 min · nota 4,93');
eq('oferta 99: terceira linha traz lucro, minimo e parada', /^Lucro R\$ 9,95 · mínimo R\$ 32,5\d · 1 parada$/.test(sp(a1.aviso).split('\n')[2]), true);
eq('oferta 99: aviso em tres linhas', a1.aviso.split('\n').length, 3);
eq('oferta: dentro de cada pedaco o espaco nao quebra a linha', a1.aviso.split('\n')[0].indexOf('R$' + String.fromCharCode(160) + '32/h') > 0 && a1.aviso.indexOf('12,5' + String.fromCharCode(160) + 'km') > 0, true);
eq('oferta: entre os pedacos o espaco e comum, para a linha quebrar ali', a1.aviso.split('\n')[0].indexOf(' · R$') > 0, true);
oferta('99 passageiro novo, busca em metros', OF2, { ok: true, valor: 7.66, km: 3.762, min: 14, nota: 0, novo: true, duvida: false, rkm: 7.66 / 3.762, minimo: 14 * m.porMinOferta, nivel: 'abaixo' });
const a2c = oferta('99 com um trecho so', OF2corte, { ok: true, valor: 7.66, km: 0.662, min: 5, duvida: true, nivel: 'duvida' });
eq('oferta com um trecho so: pede para conferir', /CONFIRA/.test(a2c.aviso) && /Só achei um trecho/.test(a2c.aviso), true);
oferta('Uber com US$ e ponto', OF3, { ok: true, valor: 22, km: 12.5, min: 23, nota: 4.96, novo: false, duvida: false, rkm: 1.76, nivel: 'abaixo' });
const a4 = oferta('Uber preco exclusivo', OF4, { ok: true, valor: 25.34, km: 6.3, min: 15, nota: 5, duvida: false, rkm: 25.34 / 6.3, rh: 101.36, lucro: 25.34 - 3.15, nivel: 'boa' });
eq('oferta Uber: primeira linha do aviso', sp(a4.aviso).split('\n')[0], '🟢 PASSA · R$ 4,02/km · R$ 101/h');
eq('oferta quase no minimo', c.avaliarOferta(c.lerOferta('R$30,00\ne 4,93\n8min (3,3km)\n22min (9,2km)'), PO).nivel, 'quase');
eq('oferta sem os minimos: so os numeros', sp(c.avaliarOferta(c.lerOferta(OF1), {}).aviso).split('\n')[0], 'R$ 1,30/km · R$ 32/h');
// formatos que ainda não apareceram em leitura de verdade: a leitura não pode quebrar
oferta('Uber com horas', 'UberX\nR$ 85,00\n* 4,80\n12 min (4.5 km) de distância\nRua A\nViagem de 1 h 5 min (62.3 km)\nRua B', { valor: 85, km: 66.8, min: 77, nota: 4.8, duvida: false });
oferta('Uber hora por extenso', 'R$ 120,50\n★ 4,75\n5 minutos (1.2 km) de distância\nViagem de 1 hora e 20 minutos (88.4 km)', { valor: 120.5, km: 89.6, min: 85, nota: 4.75 });
oferta('distancia na linha de baixo', 'R$ 40,00\n* 4,90\n5 minutos (1.0 km) de distância\nViagem de 1 hora e 20 minutos\n(39.0 km)', { valor: 40, km: 40, min: 85 });
oferta('R$ lido como RS', 'RS 16,20\ne 4,93 • 419 corridas\n8min (3,3km)\n22min (9,2km)', { valor: 16.2, km: 12.5, min: 30, nota: 4.93 });
oferta('extra sozinho na linha', 'R$7,66\nR$2,03/km\n• R$0,16 incluídos\n• R$1,55\ne Passageiro novo\n5min (662m)\n• 9min (3,1km)', { valor: 7.66, km: 3.762, novo: true });
oferta('ganhos do dia no alto da tela', 'R$ 152,30\nRua 1\nRua 2\nRua 3\nRua 4\nRua 5\nRua 6\nRua 7\nRua 8\n• UberX\nR$ 22,40\n* 4,96\n3 minutos (0.7 km) de distância\nViagem de 20 minutos (11.8 km)', { valor: 22.4, km: 12.5, nota: 4.96 });
oferta('distancia antes do tempo', 'R$ 18,00\n4,91\n3,3 km · 8 min\n9,2 km · 22 min', { valor: 18, km: 12.5, min: 30, nota: 4.91, duvida: false });
oferta('valor com milhar', 'R$ 1.250,00\n* 4,99\n10 min (3.0 km) de distância\nViagem de 5 h 30 min (420.5 km)', { valor: 1250, km: 423.5, min: 340 });
oferta('virgula perdida na distancia', 'R$16,20\ne 4,93\n8min (33km)\n22min (9,2km)', { duvida: true, nivel: 'duvida' });
oferta('aviso da leitura anterior ainda na tela', 'Ler Oferta\n' + a1.aviso + '\n' + OF4, { valor: 25.34, km: 6.3, min: 15, nota: 5, paradas: 0, duvida: false, nivel: 'boa' });
const semOferta = oferta('sem oferta na tela', 'Você está online\nProcurando viagens\n12:40', { ok: false, nivel: 'erro' });
eq('sem oferta: aviso diz que nao leu e mostra o texto', /^⚠️ Não consegui ler a oferta\nNão achei valor nem distância na tela\.\nTexto lido: Você está online \/ Procurando viagens/.test(semOferta.aviso), true);
oferta('so o valor', 'UberX\nR$ 22,40\n* 4,96\nRua A', { ok: false, valor: 22.4, nivel: 'erro' });
oferta('texto vazio', '', { ok: false });
eq('oferta: nota nao confunde com dinheiro', c.lerOferta('R$ 4,50\n3 min (1.0 km)\n10 min (2.0 km)').nota, 0);
eq('oferta: nota nao confunde com dinamico', c.lerOferta('R$ 14,50\n1,50x\n* 4,88\n3 min (1.0 km)\n10 min (2.0 km)').nota, 4.88);
eq('oferta: vale a nota mais perto dos trechos', c.lerOferta('Promo 3,50\nR$ 14,50\n* 4,88\n3 min (1.0 km)\n10 min (2.0 km)').nota, 4.88);
eq('oferta: valor por km nao vira valor da corrida', c.lerOferta('R$ 3,10 por km\nR$ 14,50\n3 min (1.0 km)\n10 min (2.0 km)').valor, 14.5);
eq('oferta: prejuizo quando o combustivel passa do valor', /Prejuízo R\$ 4,00/.test(sp(c.avaliarOferta(c.lerOferta('R$ 6,00\n10 min (5.0 km)\n20 min (15.0 km)'), PO).aviso)), true);
eq('oferta: o proprio aviso, lido de volta da tela, nao vira oferta', c.lerOferta('Ler Oferta\n' + sp(a1.aviso)).ok, false);
// o código que vai para o Atalho roda como o app Actions roda: texto lido em $text, resposta com return
const codAt = c.codigoAtalho(PO, 'Gerado em 09/12/2026. Mínimos: R$ 2,61 por km e R$ 1,01 por minuto.');
const rodaAt = (codigo, txt) => new Function('$text', codigo)(txt);
const PA = JSON.parse(/lerOferta\(\$text\),(\{[^}]*\})\)/.exec(codAt)[1]); // os números como foram escritos dentro do código (seis casas)
const avisoPA = txt => c.avaliarOferta(c.lerOferta(txt), PA).aviso;
eq('codigo do Atalho: leva o minimo por km do plano', PA.k, PO.k, 1e-6); eq('codigo do Atalho: leva o minimo por minuto', PA.m, PO.m, 1e-6); eq('codigo do Atalho: leva o combustivel por km', PA.c, PO.c, 1e-6);
eq('codigo do Atalho: mesmo aviso da pagina (99)', rodaAt(codAt, OF1), avisoPA(OF1));
eq('codigo do Atalho: mesmo aviso da pagina (Uber)', rodaAt(codAt, OF4), avisoPA(OF4));
eq('codigo do Atalho: mesmo aviso quando nao le', rodaAt(codAt, 'Você está online'), avisoPA('Você está online'));
eq('codigo do Atalho: continua valendo sem as quebras de linha', rodaAt(codAt.replace(/\n/g, ' '), OF3), avisoPA(OF3));
eq('codigo do Atalho: so letras e sinais simples', /^[\t\n -~]*$/.test(codAt), true);
eq('codigo do Atalho: roda em modo estrito', new Function('$text', '"use strict";' + codAt)(OF1), avisoPA(OF1));
eq('codigo do Atalho: entrada que nao e texto', /Não consegui ler/.test(rodaAt(codAt, undefined)), true);
eq('codigo do Atalho: cabecalho nao fecha o comentario antes da hora', rodaAt(c.codigoAtalho(PO, 'a */ return 1; /*'), OF1), avisoPA(OF1));
const codFala = c.codigoFala();
eq('fala: tirada do aviso', c.falaOferta(a4.aviso), 'passa, 4,02 por quilômetro, 101 por hora. nota 5,00.');
eq('fala: passageiro novo', c.falaOferta(c.avaliarOferta(c.lerOferta(OF2), PO).aviso), 'abaixo, 2,04 por quilômetro, 33 por hora. passageiro novo.');
eq('fala: quando nao leu', c.falaOferta(semOferta.aviso), 'não consegui ler a oferta.');
eq('fala: codigo roda igual', rodaAt(codFala, rodaAt(codAt, OF4)), c.falaOferta(a4.aviso));
eq('fala: so letras e sinais simples', /^[\t\n -~]*$/.test(codFala), true);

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
