const assert = require('assert');
const L = require('./lib');
const { svg, ln, pl, pg, rc, ci, path, tx, arrow, dim, res, cap, ind, bat, acsrc, gnd, dot, diode, npn, sw } = L;

const pt = (x, d) => x.toFixed(d).replace('.', ',');
const REF_BOYLESTAD = 'BOYLESTAD, R. L.; NASHELSKY, L. Dispositivos Eletrônicos e Teoria de Circuitos. São Paulo: Pearson.';
const REF_SEDRA = 'SEDRA, A. S.; SMITH, K. C. Microeletrônica. São Paulo: Pearson.';
const REF_ALEX = 'ALEXANDER, C. K.; SADIKU, M. N. O. Fundamentos de Circuitos Elétricos. Porto Alegre: AMGH.';
const REF_NILSSON = 'NILSSON, J. W.; RIEDEL, S. A. Circuitos Elétricos. Rio de Janeiro: LTC.';
const REF_IPC = 'IPC-2221 — Generic Standard on Printed Board Design (dimensionamento de trilhas).';
const REF_HOROWITZ = 'HOROWITZ, P.; HILL, W. The Art of Electronics. Cambridge University Press.';

const Q = [];

// ------------------------------------------------------------------ ELE-01 (intermediária) PCB: trilhas em série e paralelo
{
  const rho = 1.72e-8, t = 35e-6, I = 3.0;
  const R = (Lm, w) => rho * Lm / (w * t);
  const R50 = R(0.05, 0.5e-3), Ra = R(0.03, 0.5e-3), Rb = R(0.03, 0.25e-3);
  const Rp = Ra * Rb / (Ra + Rb);
  const dV = I * (R50 + Rp);
  assert(Math.abs(dV - 0.2064) < 5e-4);
  const w1 = I * (R50 + Ra), w2 = I * (R50 + Ra + Rb), w3 = I * (R50 + Ra / 2), w4 = I * Rp;

  let b = '';
  b += rc(10, 20, 640, 270, { fill: '#d5e8d4', stroke: '#4a7c3a', sw: 3 });
  b += tx(24, 44, 'PCB 2 camadas — vista superior (trilhas em cobre de 35 µm)', { fw: 'bold', fs: 13 });
  const cu = '#c27a28';
  // pads
  b += rc(36, 128, 30, 30, { fill: cu, stroke: '#6b3e0a', sw: 1.5 }) + tx(51, 175, 'J1', { anchor: 'middle', fw: 'bold' });
  b += rc(590, 128, 36, 30, { fill: cu, stroke: '#6b3e0a', sw: 1.5 }) + tx(608, 175, 'U1', { anchor: 'middle', fw: 'bold' });
  // trilha principal 50 mm (6 px/mm → 300 px)
  const x0 = 66, x1 = 366, x2 = 546, y0 = 143, ya = 103, yb = 183;
  b += ln(x0, y0, x1, y0, { stroke: cu, sw: 6 });
  b += ln(x1, ya, x1, yb, { stroke: cu, sw: 4 }) + ln(x2, ya, x2, yb, { stroke: cu, sw: 4 });
  b += ln(x1, ya, x2, ya, { stroke: cu, sw: 6 }) + ln(x1, yb, x2, yb, { stroke: cu, sw: 3 });
  b += ln(x2, y0, 590, y0, { stroke: cu, sw: 6 }) + ln(x2, ya, x2, y0, { stroke: cu, sw: 4 });
  b += dot(x1, y0) + dot(x2, y0);
  b += tx((x0 + x1) / 2, y0 - 14, 'w = 0,50 mm', { anchor: 'middle', fill: '#6b3e0a', fw: 'bold' });
  b += tx((x1 + x2) / 2, ya - 10, 'w = 0,50 mm', { anchor: 'middle', fill: '#6b3e0a', fw: 'bold' });
  b += tx((x1 + x2) / 2, yb + 18, 'w = 0,25 mm', { anchor: 'middle', fill: '#6b3e0a', fw: 'bold' });
  b += dim(x0, 214, x1, 214, '50 mm') + dim(x1, 250, x2, 250, '30 mm');
  b += ln(x0, 205, x0, 222, { stroke: '#0b5394', sw: 1 }) + ln(x1, 205, x1, 258, { stroke: '#0b5394', sw: 1 }) + ln(x2, 241, x2, 258, { stroke: '#0b5394', sw: 1 });
  b += tx(36, 275, 'Larguras fora de escala (exageradas). Comprimentos medidos ao longo das trilhas.', { fs: 11, fill: '#444' });
    const fig = svg(660, 300, b, 'Vista superior de uma placa de circuito impresso com trilha de 50 mm e dois ramos paralelos de 30 mm com larguras 0,50 mm e 0,25 mm');

  Q.push({
    id: 'ELE-01', disciplina: 'Eletrônica', assunto: 'Placas PCB — resistência de trilhas (série/paralelo) e queda de tensão',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'A figura mostra o trecho de alimentação de uma placa de circuito impresso entre o conector J1 e o circuito integrado U1. A trilha de 50 mm se divide em dois ramos paralelos de 30 mm cada, com larguras diferentes, que se unem novamente antes de U1. Dados: cobre com espessura de 35 µm e resistividade ρ = 1,72 × 10⁻⁸ Ω·m; corrente total de 3,0 A de J1 para U1. Desprezando as resistências dos pontos de junção e dos pads, a queda de tensão entre J1 e U1 é, aproximadamente:',
    imagem: { svg: fig, alt: 'PCB com trilha de 50 mm de 0,50 mm de largura e dois ramos paralelos de 30 mm com larguras 0,50 mm e 0,25 mm', legenda: 'Figura — trilhas de cobre entre J1 e U1 (comprimentos e larguras indicados).' },
    formula: 'R = ρ·ℓ / (w·t)     R_paralelo = R_a·R_b / (R_a + R_b)',
    correta: `${pt(dV * 1000, 0)} mV`,
    erradas: [`${pt(w2 * 1000, 0)} mV`, `${pt(w1 * 1000, 0)} mV`, `${pt(w3 * 1000, 0)} mV`, `${pt(w4 * 1000, 0)} mV`],
    resolucao: [
      'Seção transversal = largura × espessura. Trilha de 50 mm: A = 0,50 mm × 35 µm = 1,75 × 10⁻⁸ m².',
      `R₅₀ = ρ·ℓ/A = 1,72 × 10⁻⁸ · 0,050 / 1,75 × 10⁻⁸ ≈ ${pt(R50, 4)} Ω.`,
      `Ramo largo (0,50 mm, 30 mm): R_a ≈ ${pt(Ra, 4)} Ω. Ramo estreito (0,25 mm, 30 mm): R_b = 2·R_a ≈ ${pt(Rb, 4)} Ω.`,
      `Paralelo: R_p = R_a·R_b/(R_a + R_b) = (2/3)·R_a ≈ ${pt(Rp, 4)} Ω.`,
      `Resistência total ≈ ${pt(R50 + Rp, 4)} Ω.`,
      `ΔV = I·R_total = 3,0 × ${pt(R50 + Rp, 4)} ≈ ${pt(dV, 3)} V = ${pt(dV * 1000, 0)} mV.`
    ],
    formulas: ['R = ρ·ℓ/(w·t)', 'R_paralelo = R_a·R_b/(R_a + R_b)', 'ΔV = I·R'],
    explicacao: `A resistência de uma trilha é inversamente proporcional à sua seção reta. O ramo estreito tem o dobro da resistência do largo e, portanto, conduz um terço da corrente (1 A contra 2 A). Erros típicos: somar todos os trechos em série (${pt(w2 * 1000, 0)} mV), ignorar o ramo estreito (${pt(w1 * 1000, 0)} mV), tratá-lo como igual ao largo (${pt(w3 * 1000, 0)} mV) ou esquecer a trilha de 50 mm (${pt(w4 * 1000, 0)} mV).`,
    referencias: [REF_IPC, REF_ALEX + ' (associação de resistores).']
  });
}

// ------------------------------------------------------------------ ELE-02 (difícil) Thevenin + transitório RC
{
  const Vs = 12, R1 = 10e3, R2 = 20e3, C = 100e-6, Vt = 6;
  const Vth = Vs * R2 / (R1 + R2), Rth = R1 * R2 / (R1 + R2), tau = Rth * C;
  const t = tau * Math.log(Vth / (Vth - Vt));
  assert(Math.abs(t - 0.9242) < 1e-3);
  const tw1 = R1 * C * Math.log(Vth / (Vth - Vt));
  const tw2 = tau * Math.log(Vs / (Vs - Vt));
  const tw3 = R2 * C * Math.log(Vth / (Vth - Vt));
  const tw4 = (R1 + R2) * C * Math.log(Vth / (Vth - Vt));

  let b = '';
  const rail = 250;
  b += bat(80, 170, '12 V');
  b += pl([[80, 140], [80, 90], [140, 90]]) + sw(170, 90, 't = 0') + ln(200, 90, 230, 90) + res(260, 90, 'R₁ = 10 kΩ') + pl([[290, 90], [440, 90]]);
  b += dot(330, 90) + dot(440, 90);
  b += ln(330, 90, 330, 140) + res(330, 170, 'R₂ = 20 kΩ', { v: true }) + ln(330, 200, 330, rail);
  b += ln(440, 90, 440, 140) + cap(440, 170, 'C = 100 µF', { v: true }) + ln(440, 200, 440, rail);
  b += pl([[80, 200], [80, rail], [440, rail]]) + dot(330, rail) + gnd(80, rail);
  b += dim(560, 140, 560, 200, '', { off: 0 }) + tx(572, 175, 'v_C(t)', { fw: 'bold', fill: '#0b5394' });
  b += tx(100, 300, 'Capacitor inicialmente descarregado: v_C(0⁻) = 0. A chave fecha em t = 0.', { fs: 12, fill: '#444' });
  const fig = svg(640, 320, b, 'Circuito com bateria de 12 volts, chave, resistor R1 de 10 quilo-ohms em série, resistor R2 de 20 quilo-ohms e capacitor de 100 microfarads em paralelo');

  Q.push({
    id: 'ELE-02', disciplina: 'Eletrônica', assunto: 'Equivalente de Thévenin e transitório de circuito RC',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'No circuito da figura, a chave é fechada em t = 0, com o capacitor inicialmente descarregado. Após quanto tempo a tensão no capacitor atinge 6 V?',
    imagem: { svg: fig, alt: 'Fonte de 12 V, chave, R1 de 10 kΩ, R2 de 20 kΩ em paralelo com C de 100 µF', legenda: 'Figura — divisor resistivo alimentando um capacitor.' },
    formula: 'v_C(t) = V_th·[1 − e^(−t/τ)]     τ = R_th·C',
    correta: `${pt(t, 2)} s`,
    erradas: [`${pt(tw1, 2)} s`, `${pt(tw2, 2)} s`, `${pt(tw3, 2)} s`, `${pt(tw4, 2)} s`],
    resolucao: [
      'Vista pelo capacitor, a rede resistiva é substituída pelo equivalente de Thévenin.',
      `V_th = 12·R₂/(R₁ + R₂) = 12·20k/30k = ${pt(Vth, 0)} V.`,
      `R_th = R₁ // R₂ = 10k·20k/30k ≈ ${pt(Rth / 1e3, 3)} kΩ.`,
      `τ = R_th·C = ${pt(Rth / 1e3, 3)} kΩ · 100 µF ≈ ${pt(tau, 4)} s.`,
      `v_C = V_th·(1 − e^(−t/τ)) = 6 V ⇒ e^(−t/τ) = 1 − 6/8 = 1/4 ⇒ t = τ·ln 4.`,
      `t = ${pt(tau, 4)} · 1,3863 ≈ ${pt(t, 3)} s.`
    ],
    formulas: ['V_th = V_s·R₂/(R₁ + R₂)', 'R_th = R₁·R₂/(R₁ + R₂)', 'τ = R_th·C', 't = τ·ln[V_th/(V_th − v_C)]'],
    explicacao: `O capacitor não "enxerga" 12 V, e sim a tensão de Thévenin de 8 V; por isso o valor final de v_C é 8 V (e não 12 V) e a constante de tempo usa R₁//R₂. Resultados alternativos vêm de usar só R₁ (${pt(tw1, 2)} s), de usar 12 V como valor final (${pt(tw2, 2)} s), de usar só R₂ (${pt(tw3, 2)} s) ou de somar R₁ + R₂ (${pt(tw4, 2)} s).`,
    referencias: [REF_ALEX + ' (circuitos RC de primeira ordem; teorema de Thévenin).', REF_NILSSON]
  });
}

// ------------------------------------------------------------------ ELE-03 (difícil) Regulador Zener
{
  const Vin = 15, Rs = 330, Vz = 9.1, RL = 1000;
  const Voc = Vin * RL / (Rs + RL);
  assert(Voc > Vz);
  const Irs = (Vin - Vz) / Rs, IL = Vz / RL, Iz = Irs - IL, Pz = Vz * Iz;
  assert(Math.abs(Pz - 0.0799) < 1e-4);
  const w1 = Vz * Irs, w2 = Vz * IL, w3 = 0.7 * Irs;

  let b = '';
  const top = 90, bot = 250;
  b += bat(70, 170, '15 V');
  b += pl([[70, 140], [70, top], [130, top]]) + res(160, top, 'R_s = 330 Ω') + pl([[190, top], [440, top]]);
  b += dot(300, top) + dot(440, top);
  b += ln(300, top, 300, 140) + diode(300, 170, '', { rot: -90 }) + tx(316, 164, 'V_Z = 9,1 V', { anchor: 'start' }) + ln(300, 200, 300, bot);
  b += ln(440, top, 440, 140) + res(440, 170, 'R_L = 1 kΩ', { v: true }) + ln(440, 200, 440, bot);
  b += pl([[70, 200], [70, bot], [440, bot]]) + dot(300, bot) + gnd(70, bot);
  b += tx(150, 295, 'Zener ideal: tensão constante V_Z enquanto estiver em condução reversa (I_Z > 0).', { fs: 12, fill: '#444' });
  const fig = svg(600, 320, b, 'Regulador com diodo Zener de 9,1 volts, resistor série de 330 ohms, fonte de 15 volts e carga de 1 quilo-ohm em paralelo com o Zener');

  Q.push({
    id: 'ELE-03', disciplina: 'Eletrônica', assunto: 'Diodos — regulador Zener e potência dissipada',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'No regulador da figura, o diodo Zener (modelo ideal, V_Z = 9,1 V) está polarizado reversamente. Determine a potência dissipada no Zener, após verificar se ele realmente está em condução reversa.',
    imagem: { svg: fig, alt: 'Fonte de 15 V, Rs de 330 Ω, Zener de 9,1 V e RL de 1 kΩ em paralelo', legenda: 'Figura — regulador Zener com carga.' },
    formula: 'I_Rs = (V_in − V_Z)/R_s     I_L = V_Z/R_L     I_Z = I_Rs − I_L     P_Z = V_Z·I_Z',
    correta: `${pt(Pz * 1000, 1)} mW`,
    erradas: [`${pt(w1 * 1000, 1)} mW`, `${pt(w2 * 1000, 1)} mW`, `${pt(w3 * 1000, 1)} mW`, '0 mW'],
    resolucao: [
      `Teste de condução: sem o Zener, a tensão na carga seria V_in·R_L/(R_s + R_L) = 15·1000/1330 ≈ ${pt(Voc, 2)} V > 9,1 V; logo o Zener conduz e fixa 9,1 V.`,
      `Corrente em R_s: (15 − 9,1)/330 ≈ ${pt(Irs * 1000, 2)} mA.`,
      `Corrente na carga: 9,1/1000 = ${pt(IL * 1000, 2)} mA.`,
      `Corrente no Zener (lei dos nós): I_Z = ${pt(Irs * 1000, 2)} − ${pt(IL * 1000, 2)} ≈ ${pt(Iz * 1000, 2)} mA.`,
      `P_Z = V_Z·I_Z = 9,1 × ${pt(Iz * 1000, 2)} mA ≈ ${pt(Pz * 1000, 1)} mW.`
    ],
    formulas: ['I_Rs = (V_in − V_Z)/R_s', 'I_L = V_Z/R_L', 'I_Z = I_Rs − I_L', 'P_Z = V_Z·I_Z'],
    explicacao: `O Zener absorve apenas a diferença entre a corrente de entrada e a da carga. ${pt(w1 * 1000, 1)} mW seria a potência se toda a corrente de R_s passasse pelo Zener (carga desconectada); ${pt(w2 * 1000, 1)} mW é V_Z·I_L, a potência da carga. A hipótese de "Zener cortado" (0 mW) é falsa porque a tensão de circuito aberto no ponto de ligação excede V_Z.`,
    referencias: [REF_BOYLESTAD + ' (diodos Zener).', REF_SEDRA]
  });
}

// ------------------------------------------------------------------ ELE-04 (difícil) BJT polarização por divisor de tensão
{
  const VCC = 12, R1 = 47e3, R2 = 10e3, RC = 2.2e3, RE = 1e3, beta = 100, VBE = 0.7;
  const Vth = VCC * R2 / (R1 + R2), Rth = R1 * R2 / (R1 + R2);
  const IB = (Vth - VBE) / (Rth + (beta + 1) * RE), IC = beta * IB, IE = (beta + 1) * IB;
  const VCE = VCC - IC * RC - IE * RE;
  assert(VCE > 0.2 && Math.abs(VCE - 7.87) < 0.01, 'ELE-04 ' + VCE);
  const IEa = (Vth - VBE) / RE, VCEa = VCC - IEa * (RC + RE);       // desprezando IB
  const VCEb = VCC - IC * RC;                                         // esquecendo a queda em RE
  const IEc = Vth / RE, VCEc = VCC - IEc * (RC + RE);                 // esquecendo VBE
  assert(Math.abs(VCEa - 7.50) < 0.01);

  let b = '';
  const bx = 300, by = 200;
  b += tx(150, 30, 'V_CC = 12 V', { anchor: 'middle', fw: 'bold', fs: 14 }) + ln(150, 34, 150, 40, { sw: 2 });
  b += pl([[150, 40], [310, 40]]) + dot(150, 40) + ln(310, 40, 310, 65) + res(310, 95, 'R_C = 2,2 kΩ', { v: true }) + ln(310, 125, 310, 160);
  b += ln(150, 40, 150, 70) + res(150, 100, 'R₁ = 47 kΩ', { v: true }) + ln(150, 130, 150, by) + dot(150, by);
  b += ln(150, by, 150, 230) + res(150, 260, 'R₂ = 10 kΩ', { v: true }) + ln(150, 290, 150, 330);
  b += ln(150, by, 286, by) + npn(bx, by, '');
  b += ln(310, 240, 310, 255) + res(310, 285, 'R_E = 1 kΩ', { v: true }) + ln(310, 315, 310, 330);
  b += pl([[150, 330], [310, 330]]) + gnd(230, 330) + dot(230, 330);
  b += dim(400, 160, 400, 240, '', { off: 0 }) + tx(412, 205, 'V_CE', { fw: 'bold', fill: '#0b5394', fs: 14 });
  b += tx(344, 168, 'C', { fs: 12 }) + tx(344, 244, 'E', { fs: 12 }) + tx(262, by - 8, 'B', { fs: 12, anchor: 'end' });
  b += rc(430, 70, 150, 64, { fill: '#fff8e1', stroke: '#b8860b', sw: 1.2 }) + tx(440, 92, 'β = 100', { fw: 'bold' }) + tx(440, 112, 'V_BE = 0,7 V (ativa)', { fw: 'bold' });
  const fig = svg(600, 380, b, 'Transistor NPN com polarização por divisor de tensão: R1 47k, R2 10k, RC 2,2k, RE 1k e VCC de 12 volts');

  Q.push({
    id: 'ELE-04', disciplina: 'Eletrônica', assunto: 'Transistores BJT — polarização por divisor de tensão (ponto de operação)',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'O transistor NPN do circuito da figura opera na região ativa direta, com β = 100 e V_BE = 0,7 V. Sem desprezar a corrente de base, determine a tensão coletor-emissor V_CE no ponto de operação.',
    imagem: { svg: fig, alt: 'Circuito de polarização por divisor de tensão com BJT NPN, VCC 12 V', legenda: 'Figura — polarização por divisor de tensão.' },
    formula: 'V_TH = V_CC·R₂/(R₁+R₂)   R_TH = R₁//R₂   I_B = (V_TH − V_BE)/[R_TH + (β+1)·R_E]',
    correta: `${pt(VCE, 2)} V`,
    erradas: [`${pt(VCEa, 2)} V`, `${pt(VCEb, 2)} V`, `${pt(VCEc, 2)} V`, '0,2 V'],
    resolucao: [
      `Thévenin da base: V_TH = 12·10k/57k ≈ ${pt(Vth, 3)} V e R_TH = 47k // 10k ≈ ${pt(Rth / 1e3, 3)} kΩ.`,
      `Malha base-emissor: V_TH = I_B·R_TH + V_BE + (β+1)·I_B·R_E ⇒ I_B = (${pt(Vth, 3)} − 0,7)/(${pt(Rth / 1e3, 3)}k + 101·1k) ≈ ${pt(IB * 1e6, 2)} µA.`,
      `I_C = β·I_B ≈ ${pt(IC * 1e3, 3)} mA e I_E = (β+1)·I_B ≈ ${pt(IE * 1e3, 3)} mA.`,
      `Malha coletor-emissor: V_CE = V_CC − I_C·R_C − I_E·R_E = 12 − ${pt(IC * RC, 3)} − ${pt(IE * RE, 3)} ≈ ${pt(VCE, 2)} V.`,
      'V_CE > 0,2 V confirma a hipótese de região ativa.'
    ],
    formulas: ['V_TH = V_CC·R₂/(R₁ + R₂)', 'R_TH = R₁·R₂/(R₁ + R₂)', 'I_B = (V_TH − V_BE)/[R_TH + (β+1)·R_E]', 'V_CE = V_CC − I_C·R_C − I_E·R_E'],
    explicacao: `Desprezar I_B (divisor "rígido") dá V_CE ≈ ${pt(VCEa, 2)} V, aproximação razoável mas diferente do valor exato pedido. Outros erros: esquecer a queda em R_E (${pt(VCEb, 2)} V) ou esquecer V_BE (${pt(VCEc, 2)} V). A resistência R_TH = 8,2 kΩ não é desprezível frente a (β+1)·R_E ≈ 101 kΩ, o que justifica o cálculo completo.`,
    referencias: [REF_SEDRA + ' (polarização de TBJ).', REF_BOYLESTAD]
  });
}

// ------------------------------------------------------------------ ELE-05 (muito difícil) Correção de fator de potência
{
  const V = 220, f = 60, R = 30, X = 40, pfT = 0.95;
  const Z2 = R * R + X * X, P = V * V * R / Z2, Q0 = V * V * X / Z2, S0 = V * V / Math.sqrt(Z2);
  const Qt = P * Math.tan(Math.acos(pfT)), Qc = Q0 - Qt;
  const w = 2 * Math.PI * f, C = Qc / (w * V * V);
  assert(Math.abs(C * 1e6 - 31.98) < 0.05, 'ELE-05 ' + C);
  const Cu = Q0 / (w * V * V), Cw = Qc / (f * V * V), Cp = Qc / (w * (V * Math.SQRT2) ** 2), Ch = Cu / 2;

  let b = '';
  const top = 70, bot = 300, xs = 160, xc = 340, xr = 490;
  b += acsrc(xs, 185, '220 V (rms)\n60 Hz');
  b += pl([[xs, 155], [xs, top], [xr, top]]) + pl([[xs, 215], [xs, bot], [xr, bot]]);
  b += dot(xc, top) + dot(xc, bot);
  b += ln(xc, top, xc, 155) + cap(xc, 185, 'C', { v: true }) + ln(xc, 215, xc, bot);
  b += ln(xr, top, xr, 110) + res(xr, 140, 'R = 30 Ω', { v: true }) + ln(xr, 170, xr, 200) + ind(xr, 230, 'X_L = 40 Ω', { v: true }) + ln(xr, 260, xr, bot);
  b += tx(xc + 14, 120, 'C = ?', { fw: 'bold', fill: '#b03a2e', fs: 14 });
  b += tx(xr + 90, 190, 'carga\nindutiva', { fs: 12, fill: '#444', anchor: 'middle' });
  b += tx(320, 335, 'Capacitor em paralelo com a carga.\nDeseja-se fator de potência 0,95 (indutivo) para o conjunto.', { fs: 12, fill: '#444', anchor: 'middle' });
  const fig = svg(640, 370, b, 'Fonte de 220 volts a 60 hertz alimentando uma carga RL série de 30 ohms e reatância 40 ohms com um capacitor C em paralelo');

  Q.push({
    id: 'ELE-05', disciplina: 'Eletrônica', assunto: 'Circuitos CA — potências e correção de fator de potência',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'Uma carga composta por um resistor de 30 Ω em série com um indutor de reatância 40 Ω (a 60 Hz) é alimentada por uma fonte senoidal de 220 V (valor eficaz). Para corrigir o fator de potência do conjunto para 0,95 indutivo, liga-se um capacitor em paralelo com a carga, como na figura. O valor mais próximo da capacitância necessária é:',
    imagem: { svg: fig, alt: 'Fonte CA de 220 V e 60 Hz com carga RL em série (30 Ω e 40 Ω) e capacitor C em paralelo', legenda: 'Figura — correção de fator de potência com capacitor em paralelo.' },
    formula: 'P = V²·R/|Z|²   Q = V²·X/|Z|²   Q_C = P·(tg φ₁ − tg φ₂)   C = Q_C / (ω·V²)',
    correta: `${pt(C * 1e6, 1)} µF`,
    erradas: [`${pt(Cu * 1e6, 1)} µF`, `${pt(Cp * 1e6, 1)} µF`, `${pt(Cw * 1e6, 0)} µF`, `${pt(Ch * 1e6, 1)} µF`],
    resolucao: [
      `|Z| = √(30² + 40²) = 50 Ω, fator de potência original cos φ₁ = 30/50 = 0,6 (indutivo).`,
      `P = V²·R/|Z|² = 220²·30/2500 = ${pt(P, 1)} W.  Q_L = V²·X/|Z|² = ${pt(Q0, 1)} var.`,
      `Para cos φ₂ = 0,95: tg φ₂ = tg(arccos 0,95) ≈ ${pt(Math.tan(Math.acos(pfT)), 4)}, logo Q_final = P·tg φ₂ ≈ ${pt(Qt, 1)} var.`,
      `Reativo a compensar: Q_C = Q_L − Q_final ≈ ${pt(Qc, 1)} var.`,
      `ω = 2π·60 ≈ ${pt(w, 2)} rad/s. Como Q_C = ω·C·V²: C = ${pt(Qc, 1)}/(${pt(w, 2)}·48400) ≈ ${pt(C * 1e6, 1)} µF.`
    ],
    formulas: ['|Z|² = R² + X²', 'P = V²·R/|Z|²', 'Q = V²·X/|Z|²', 'Q_C = P·(tg φ₁ − tg φ₂)', 'C = Q_C/(2π·f·V²)'],
    explicacao: `O capacitor em paralelo não altera a potência ativa (a tensão e a carga são as mesmas); apenas reduz a potência reativa líquida. Compensar todo o reativo (fator 1,0) exigiria ${pt(Cu * 1e6, 1)} µF. Usar o valor de pico de 220 V (311 V) divide C por 2 (${pt(Cp * 1e6, 1)} µF), e usar ω = 60 rad/s em vez de 2π·60 multiplica C por ≈ 6,3 (${pt(Cw * 1e6, 0)} µF).`,
    referencias: [REF_NILSSON + ' (potência em regime senoidal).', REF_ALEX]
  });
}

// ------------------------------------------------------------------ ELE-06 (muito difícil) Ponte de Wheatstone desequilibrada
{
  const V = 10, R1 = 100, R2 = 200, R3 = 300, R4 = 150, Rg = 50;
  const VC = V * R2 / (R1 + R2), VD = V * R4 / (R3 + R4), Vth = VC - VD;
  const Rth = R1 * R2 / (R1 + R2) + R3 * R4 / (R3 + R4);
  const Ig = Vth / (Rth + Rg);
  // conferência por análise nodal completa (nós C e D, B = 0, A = V)
  const G = [[1 / R1 + 1 / R2 + 1 / Rg, -1 / Rg], [-1 / Rg, 1 / R3 + 1 / R4 + 1 / Rg]];
  const I = [V / R1, V / R3];
  const det = G[0][0] * G[1][1] - G[0][1] * G[1][0];
  const vC = (I[0] * G[1][1] - G[0][1] * I[1]) / det, vD = (G[0][0] * I[1] - G[1][0] * I[0]) / det;
  assert(Math.abs((vC - vD) / Rg - Ig) < 1e-9, 'ELE-06 nodal');
  assert(Math.abs(Ig * 1000 - 15.385) < 0.001);
  const w1 = Vth / Rth, w2 = Vth / Rg, w3 = Vth / ((R1 + R3) * (R2 + R4) / (R1 + R3 + R2 + R4) + Rg);

  let b = '';
  const top = 60, bot = 300, xl = 200, xr = 460;
  b += bat(90, 180, '10 V');
  b += pl([[90, 150], [90, top], [xr, top]]) + pl([[90, 210], [90, bot], [xr, bot]]) + gnd(90, bot);
  b += dot(xl, top) + dot(xl, bot) + dot(xr, top) + dot(xr, bot);
  b += ln(xl, top, xl, 85) + res(xl, 115, 'R₁ = 100 Ω', { v: true }) + ln(xl, 145, xl, 215) + res(xl, 245, 'R₂ = 200 Ω', { v: true }) + ln(xl, 275, xl, bot);
  b += ln(xr, top, xr, 85) + res(xr, 115, 'R₃ = 300 Ω', { v: true }) + ln(xr, 145, xr, 215) + res(xr, 245, 'R₄ = 150 Ω', { v: true }) + ln(xr, 275, xr, bot);
  b += ln(xl, 180, 300, 180) + res(330, 180, '', {}) + ln(360, 180, xr, 180) + dot(xl, 180) + dot(xr, 180);
  b += tx(330, 164, 'R_g = 50 Ω', { anchor: 'middle' });
  b += arrow(292, 205, 368, 205, { stroke: '#b03a2e', sw: 1.8, head: 8 }) + tx(330, 224, 'I_g (C → D)', { anchor: 'middle', fill: '#b03a2e', fw: 'bold' });
  b += tx(xl - 12, 176, 'C', { anchor: 'end', fw: 'bold', fs: 15 }) + tx(xr + 12, 176, 'D', { fw: 'bold', fs: 15 });
  b += tx(330, top - 10, 'A', { anchor: 'middle', fw: 'bold', fs: 15 }) + tx(330, bot + 22, 'B', { anchor: 'middle', fw: 'bold', fs: 15 });
  const fig = svg(640, 340, b, 'Ponte de Wheatstone com R1 100, R2 200, R3 300, R4 150 e resistor de detector Rg de 50 ohms entre os nós C e D, alimentada por 10 volts');

  Q.push({
    id: 'ELE-06', disciplina: 'Eletrônica', assunto: 'Circuitos mistos — ponte desequilibrada (Thévenin / análise nodal)',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'A ponte da figura é alimentada por uma fonte ideal de 10 V. O resistor R_g = 50 Ω representa o detector ligado entre os nós C e D. Todos os resistores são ideais. O módulo da corrente I_g que circula em R_g é, aproximadamente:',
    imagem: { svg: fig, alt: 'Ponte com quatro resistores e detector Rg entre C e D', legenda: 'Figura — ponte de Wheatstone desequilibrada.' },
    formula: 'I_g = V_th / (R_th + R_g)    V_th = V_C − V_D (circuito aberto)    R_th = (R₁//R₂) + (R₃//R₄)',
    correta: `${pt(Ig * 1000, 1)} mA`,
    erradas: [`${pt(w3 * 1000, 1)} mA`, `${pt(w1 * 1000, 1)} mA`, `${pt(w2 * 1000, 1)} mA`, '0 mA'],
    resolucao: [
      'O circuito não é redutível a associações simples em série/paralelo (R_g liga dois nós internos); usa-se Thévenin nos terminais C–D.',
      `Tensões em aberto (B como referência): V_C = 10·200/300 ≈ ${pt(VC, 3)} V e V_D = 10·150/450 ≈ ${pt(VD, 3)} V.`,
      `V_th = V_C − V_D ≈ ${pt(Vth, 3)} V.`,
      `Resistência de Thévenin (fonte em curto, A = B): R_th = (100//200) + (300//150) ≈ ${pt(R1 * R2 / (R1 + R2), 2)} + ${pt(R3 * R4 / (R3 + R4), 2)} = ${pt(Rth, 2)} Ω.`,
      `I_g = V_th/(R_th + R_g) = ${pt(Vth, 3)}/(${pt(Rth, 2)} + 50) ≈ ${pt(Ig * 1000, 2)} mA, de C para D.`,
      'Conferência por análise nodal (2 equações, nós C e D): mesma corrente.'
    ],
    formulas: ['V_th = V_C − V_D', 'R_th = (R₁·R₂)/(R₁ + R₂) + (R₃·R₄)/(R₃ + R₄)', 'I_g = V_th/(R_th + R_g)'],
    explicacao: `A ponte não está equilibrada (R₁/R₂ = 0,5 ≠ R₃/R₄ = 2), logo I_g ≠ 0. Ignorar R_g em R_th resultaria em ${pt(w1 * 1000, 1)} mA; ignorar R_th em ${pt(w2 * 1000, 1)} mA. O valor ${pt(w3 * 1000, 1)} mA vem de associar (R₁+R₃) com (R₂+R₄), arranjo que só valeria se C e D fossem ligados às extremidades erradas.`,
    referencias: [REF_ALEX + ' (teoremas de rede; análise nodal).', REF_NILSSON, REF_HOROWITZ]
  });
}

module.exports = Q;
