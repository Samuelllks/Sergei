const assert = require('assert');
const L = require('./lib');
const { svg, ln, pl, pg, rc, ci, path, tx, arrow, dim, dot } = L;

const pt = (x, d = 1) => x.toFixed(d).replace('.', ',').replace('-', '−');
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

const REF_SICILIANO = 'SICILIANO, B. et al. Robotics: Modelling, Planning and Control. Springer.';
const REF_SIEGWART = 'SIEGWART, R.; NOURBAKHSH, I. R.; SCARAMUZZA, D. Introduction to Autonomous Mobile Robots. MIT Press.';
const REF_CRAIG = 'CRAIG, J. J. Robótica. São Paulo: Pearson.';
const REF_OGATA = 'OGATA, K. Engenharia de Controle Moderno. São Paulo: Pearson.';
const REF_ASTROM = 'ÅSTRÖM, K. J.; HÄGGLUND, T. PID Controllers: Theory, Design, and Tuning. ISA.';
const REF_ESP = 'Espressif Systems. ESP32 Technical Reference Manual — UART Controller.';
const REF_CHAPMAN = 'CHAPMAN, S. J. Fundamentos de Máquinas Elétricas. Porto Alegre: AMGH (motores CC).';
const REF_TANENBAUM = 'TANENBAUM, A. S.; WETHERALL, D. Redes de Computadores. São Paulo: Pearson (transmissão serial assíncrona).';

const Q = [];

// helpers de figura ------------------------------------------------------------
const box = (x, y, w, h, s, o = {}) =>
  rc(x - w / 2, y - h / 2, w, h, { fill: o.fill || '#fff', stroke: o.stroke || '#111', sw: o.sw || 1.8, rx: o.rx === undefined ? 6 : o.rx }) +
  tx(x, y - ((String(s).split('\n').length - 1) * (o.fs || 13) * 0.62) + 4.5, s, { anchor: 'middle', fs: o.fs || 13, fw: o.fw });
const diamond = (x, y, w, h, s, o = {}) =>
  pg([[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]], { fill: o.fill || '#fff8e1', stroke: '#111', sw: 1.8 }) +
  tx(x, y + 4.5, s, { anchor: 'middle', fs: o.fs || 13 });

// ------------------------------------------------------------------ ROB-01 odometria de robô diferencial (difícil)
{
  const ppr = 20, quad = 4, red = 30, D = 65, Lb = 150;
  const cpr = ppr * quad * red;                         // 2400
  const nE = 5400, nD = 6000;
  const circ = Math.PI * D;
  const dE = nE / cpr * circ, dD = nD / cpr * circ;
  const dth = (dD - dE) / Lb;                           // rad (anti-horário positivo)
  assert(cpr === 2400 && Math.abs(deg(dth) - 19.5) < 0.05, 'ROB-01 ' + deg(dth));
  const dC = (dD + dE) / 2;
  const wrong4 = deg(((nD - nE) / (cpr / 4) * circ) / Lb);   // sem decodificação x4
  const wrongHalfL = deg((dD - dE) / (Lb / 2));
  const wrongR = deg(((nD - nE) / cpr * Math.PI * (D / 2)) / Lb);
  assert(Math.abs(wrong4 - 4 * deg(dth)) < 1e-9);

  let b = '';
  // vista superior; robô aponta para a direita (+x)
  const cx = 240, cy = 170;
  b += arrow(60, 300, 130, 300, { sw: 1.6 }) + arrow(60, 300, 60, 230, { sw: 1.6 }) + tx(136, 304, 'x') + tx(52, 226, 'y', { anchor: 'end' });
  b += rc(cx - 90, cy - 55, 180, 110, { fill: '#e8f0fe', stroke: '#0b5394', sw: 2.4, rx: 14 });
  b += rc(cx - 45, cy - 93, 90, 38, { fill: '#333', stroke: '#111', sw: 1.5, rx: 6 }) + rc(cx - 45, cy + 55, 90, 38, { fill: '#333', stroke: '#111', sw: 1.5, rx: 6 });
  b += tx(cx, cy - 98, 'roda esquerda', { anchor: 'middle', fs: 12, fill: '#111' }) + tx(cx, cy + 118, 'roda direita', { anchor: 'middle', fs: 12, fill: '#111' });
  b += ci(cx - 78, cy, 9, { fill: '#bbb', sw: 1.6 }) + tx(cx - 84, cy + 24, 'esfera\nlivre', { anchor: 'start', fs: 10, fill: '#444' });
  b += ci(cx, cy, 4, { fill: '#b03a2e', stroke: '#b03a2e' }) + tx(cx + 10, cy - 8, 'C', { fw: 'bold', fill: '#b03a2e' });
  b += arrow(cx, cy, cx + 78, cy, { stroke: '#b03a2e', sw: 2.2 }) + tx(cx + 22, cy - 10, 'frente', { fill: '#b03a2e', fw: 'bold', fs: 12 });
  b += dim(cx + 105, cy - 74, cx + 105, cy + 74, '', { off: 0 }) + tx(cx + 114, cy + 4, 'L = 150 mm', { fs: 12, fill: '#0b5394', fw: 'bold' });
  b += ln(cx + 40, cy - 74, cx + 110, cy - 74, { stroke: '#0b5394', sw: 1, dash: '4 3' }) + ln(cx + 40, cy + 74, cx + 110, cy + 74, { stroke: '#0b5394', sw: 1, dash: '4 3' });
  // quadro de dados
  b += rc(430, 40, 250, 205, { fill: '#fff8e1', stroke: '#b8860b', sw: 1.4 });
  b += tx(442, 62, 'Dados do conjunto motor–roda', { fw: 'bold' });
  b += tx(442, 86, 'Encoder no eixo do motor:\n20 pulsos por volta, por canal (A e B)', { fs: 12 });
  b += tx(442, 128, 'Decodificação em quadratura ×4', { fs: 12 });
  b += tx(442, 148, 'Redução da caixa: 30 : 1 (motor : roda)', { fs: 12 });
  b += tx(442, 168, 'Diâmetro da roda: D = 65 mm', { fs: 12 });
  b += tx(442, 196, 'Contagens no intervalo:', { fs: 12, fw: 'bold' });
  b += tx(442, 216, 'esquerda = 5.400    direita = 6.000', { fs: 12 });
  b += tx(442, 236, '(contagens já decodificadas)', { fs: 11, fill: '#444' });
  b += tx(20, 20, 'Vista superior — robô de tração diferencial', { fw: 'bold' });
  const fig = svg(720, 330, b, 'Vista superior de um robô diferencial com distância entre rodas 150 mm e quadro de dados de encoders');

  Q.push({
    id: 'ROB-01', disciplina: 'Robótica', assunto: 'Cinemática de robô diferencial — odometria com encoders em quadratura',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'O robô da figura usa encoders no eixo dos motores. Em um intervalo de tempo, as rodas esquerda e direita acumularam as contagens indicadas. Supondo que não haja deslizamento das rodas, qual foi a variação de orientação (heading) do robô nesse intervalo, tomando o sentido anti-horário (vista superior, com y para a esquerda da frente) como positivo?',
    imagem: { svg: fig, alt: 'Robô diferencial visto de cima com distância entre rodas de 150 mm e dados do encoder', legenda: 'Figura — robô diferencial e dados do encoder (valores já decodificados em ×4).' },
    formula: 'N_roda = PPR · 4 · i     d = (N/N_roda)·π·D     Δθ = (d_dir − d_esq)/L',
    correta: `+${pt(deg(dth), 1)}°`,
    erradas: [`+${pt(wrong4, 1)}°`, `+${pt(wrongHalfL, 1)}°`, `+${pt(wrongR, 1)}°`, `−${pt(deg(dth), 1)}°`],
    resolucao: [
      `Contagens por volta da roda: 20 pulsos × 4 (quadratura) × 30 (redução) = ${cpr}.`,
      `Perímetro da roda: π·D = π·65 ≈ ${pt(circ, 2)} mm.`,
      `Distância percorrida pela roda esquerda: 5400/2400 × ${pt(circ, 2)} ≈ ${pt(dE, 1)} mm. Pela direita: 6000/2400 × ${pt(circ, 2)} ≈ ${pt(dD, 1)} mm.`,
      `Giro: Δθ = (d_dir − d_esq)/L = (${pt(dD, 1)} − ${pt(dE, 1)})/150 ≈ ${pt(dth, 4)} rad ≈ ${pt(deg(dth), 1)}°.`,
      'A roda direita percorre mais caminho; o robô vira para a esquerda, que é o sentido anti-horário (positivo).',
      `Complemento: o centro avança (d_esq + d_dir)/2 ≈ ${pt(dC, 1)} mm.`
    ],
    formulas: ['Δs = (d_dir + d_esq)/2', 'Δθ = (d_dir − d_esq)/L'],
    explicacao: `Erros previsíveis: usar 600 contagens/volta (sem ×4 e sem considerar os dois canais) multiplica o resultado por 4 (${pt(wrong4, 1)}°); dividir por L/2 em vez de L dobra o ângulo (${pt(wrongHalfL, 1)}°); usar π·r em vez de π·D divide por 2 (${pt(wrongR, 1)}°); e a troca de sinal (−${pt(deg(dth), 1)}°) inverte o sentido da curva.`,
    referencias: [REF_SIEGWART + ' (cap. 3, cinemática de robôs móveis).', REF_SICILIANO]
  });
}

// ------------------------------------------------------------------ ROB-02 motor CC com PWM (difícil)
{
  const V0 = 12, I0 = 0.30, w0rpm = 3000, Ib = 6.0;
  const w0 = w0rpm * 2 * Math.PI / 60;
  const R = V0 / Ib;
  const Ke = (V0 - I0 * R) / w0;
  const Vm = 0.5 * V0, tauL = 0.050;
  const I = tauL / Ke + I0;
  const w = (Vm - I * R) / Ke, rpm = w * 60 / (2 * Math.PI);
  assert(Math.abs(rpm - 695.8) < 0.3, 'ROB-02 ' + rpm);
  const Ia = tauL / Ke, rpmA = (Vm - Ia * R) / Ke * 60 / (2 * Math.PI);
  const rpmB = 0.5 * w0rpm;
  const rpmC = (V0 - I * R) / Ke * 60 / (2 * Math.PI);
  const tstall = Ke * (Vm / R - I0);
  assert(tstall > tauL);

  let b = '';
  // forma de onda PWM
  const gx = 40, gy = 150, hh = 80, T = 120;
  b += tx(20, 22, 'Sinal PWM na ponte H (tensão média aplicada ao motor)', { fw: 'bold' });
  b += arrow(gx - 10, gy, gx + 4 * T + 30, gy, { sw: 1.6 }) + arrow(gx, gy + 12, gx, gy - hh - 25, { sw: 1.6 });
  b += tx(gx + 4 * T + 34, gy + 16, 't', { fs: 13 }) + tx(gx - 6, gy - hh - 28, 'v (V)', { anchor: 'end', fs: 12 });
  let pts = [[gx, gy]];
  for (let k = 0; k < 4; k++) {
    const x = gx + k * T;
    pts.push([x, gy - hh], [x + T / 2, gy - hh], [x + T / 2, gy], [x + T, gy]);
  }
  b += pl(pts, { stroke: '#b03a2e', sw: 2.6 });
  b += tx(gx - 6, gy - hh + 4, '12', { anchor: 'end', fs: 12 }) + tx(gx - 14, gy + 4, '0', { anchor: 'end', fs: 12 });
  b += dim(gx, gy + 28, gx + T, gy + 28, 'período T', { off: 14 });
  b += dim(gx + 4, gy - hh - 12, gx + T / 2, gy - hh - 12, 't_on', { off: 12 });
  b += tx(gx + 2.3 * T, gy - hh - 14, 'razão cíclica (duty) = 50 %', { fill: '#0b5394', fw: 'bold', fs: 12 });
  b += tx(gx, gy + 70, 'Frequência de PWM muito maior que a dinâmica elétrica e mecânica:\nconsidere apenas o valor médio da tensão.', { fs: 12, fill: '#444' });
  // tabela
  const tx0 = 40, ty0 = 260, cw = [150, 80, 80, 110], rh = 28;
  const head = ['Ensaio (V = 12 V)', 'V (V)', 'I (A)', 'ω (rpm)'], rows = [['Sem carga (a vazio)', '12,0', '0,30', '3.000'], ['Rotor bloqueado', '12,0', '6,00', '0']];
  let xx = tx0;
  head.forEach((h, i) => { b += rc(xx, ty0, cw[i], rh, { fill: '#d9e2f3', stroke: '#111', sw: 1.2 }) + tx(xx + cw[i] / 2, ty0 + 19, h, { anchor: 'middle', fw: 'bold', fs: 12 }); xx += cw[i]; });
  rows.forEach((r, j) => { xx = tx0; r.forEach((c, i) => { b += rc(xx, ty0 + rh * (j + 1), cw[i], rh, { fill: '#fff', stroke: '#111', sw: 1 }) + tx(xx + cw[i] / 2, ty0 + rh * (j + 1) + 19, c, { anchor: 'middle', fs: 12 }); xx += cw[i]; }); });
  b += tx(tx0, ty0 + rh * 3 + 24, 'Ensaios com tensão contínua de 12 V. A corrente a vazio representa o atrito (torque de atrito constante).', { fs: 11, fill: '#444' });
  const fig = svg(560, 400, b, 'Forma de onda PWM de 12 volts com razão cíclica de 50 por cento e tabela de ensaios do motor a vazio e com rotor bloqueado');

  Q.push({
    id: 'ROB-02', disciplina: 'Robótica', assunto: 'Motores CC — caracterização por ensaios, PWM e ponto de operação',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Um motor CC de ímã permanente foi ensaiado com 12 V, resultando na tabela da figura. Em seguida, ele é alimentado por uma ponte H ideal com PWM de 50 % de razão cíclica a partir de uma fonte de 12 V, acionando uma carga que exige torque de 0,050 N·m no eixo (além do atrito já representado pela corrente a vazio). Desprezando indutância e queda no driver, a velocidade em regime permanente é, aproximadamente:',
    imagem: { svg: fig, alt: 'Forma de onda PWM com duty de 50 por cento e tabela de ensaios do motor', legenda: 'Figura — PWM aplicado ao motor e dados dos ensaios (a vazio e rotor bloqueado).' },
    formula: 'V = R·I + Ke·ω     τ = Kt·I (Kt = Ke em unidades SI)     V_médio = D·V_bat',
    correta: `≈ ${pt(rpm, 0)} rpm`,
    erradas: [`≈ ${pt(rpmA, 0)} rpm`, `≈ ${pt(rpmB, 0)} rpm`, `≈ ${pt(rpmC, 0)} rpm`, 'O motor não gira, pois o torque exigido excede o torque de rotor bloqueado disponível com 6 V'],
    resolucao: [
      `Resistência de armadura (rotor bloqueado, ω = 0): R = V/I = 12/6,00 = ${pt(R, 1)} Ω.`,
      `Velocidade a vazio: ω₀ = 3000 rpm = ${pt(w0, 2)} rad/s. Tensão induzida a vazio: E = V − I₀·R = 12 − 0,30·2 = 11,4 V.`,
      `Constante da força contraeletromotriz: Ke = E/ω₀ = 11,4/${pt(w0, 2)} ≈ ${pt(Ke, 5)} V·s/rad (e Kt = Ke em unidades SI, N·m/A).`,
      `Corrente necessária: carga + atrito. I = τ_carga/Kt + I₀ = 0,050/${pt(Ke, 5)} + 0,30 ≈ ${pt(I, 3)} A.`,
      `Tensão média com 50 %: V = 0,5 × 12 = 6 V.`,
      `ω = (V − R·I)/Ke = (6 − 2·${pt(I, 3)})/${pt(Ke, 5)} ≈ ${pt(w, 1)} rad/s ≈ ${pt(rpm, 0)} rpm.`,
      `Verificação: o torque útil de rotor bloqueado com 6 V seria Kt·(6/2 − 0,30) ≈ ${pt(tstall, 3)} N·m > 0,050 N·m; logo o motor gira.`
    ],
    formulas: ['R = V_bloq/I_bloq', 'Ke = (V − I₀R)/ω₀', 'I = τ/Kt + I₀', 'ω = (V − R·I)/Ke'],
    explicacao: `Esquecer o atrito (I₀) dá ≈ ${pt(rpmA, 0)} rpm; supor que 50 % de PWM reduz a velocidade a vazio à metade, sem considerar a carga, dá ≈ ${pt(rpmB, 0)} rpm; aplicar 12 V em vez da tensão média dá ≈ ${pt(rpmC, 0)} rpm. A última alternativa é falsa: o torque de rotor bloqueado com 6 V (≈ ${pt(tstall, 3)} N·m) supera a carga.`,
    referencias: [REF_CHAPMAN + ' (motores CC de ímã permanente).', REF_SICILIANO + ' (atuadores).']
  });
}

// ------------------------------------------------------------------ ROB-03 PID discreto (difícil)
{
  const Kp = 2.0, Ki = 1.5, Kd = 0.4, Ts = 0.1, e = [0, 1.0, 0.6, 0.2];
  const S = e.reduce((a, b) => a + b, 0);
  const u = Kp * e[3] + Ki * Ts * S + Kd * (e[3] - e[2]) / Ts;
  assert(Math.abs(u + 0.93) < 1e-12, 'ROB-03 ' + u);
  const uA = Kp * e[3] + Ki * S + Kd * (e[3] - e[2]) / Ts;             // esquece Ts na integral
  const uB = Kp * e[3] + Ki * Ts * S + Kd * (e[3] - e[2]);             // esquece /Ts na derivada
  const uC = Kp * e[3] + Ki * Ts * S - Kd * (e[3] - e[2]) / Ts;        // sinal da derivada trocado
  const uD = Kd * (e[3] - e[2]) / Ts;
  assert(new Set([u, uA, uB, uC, uD].map(v => v.toFixed(3))).size === 5);

  let b = '';
  b += tx(20, 22, 'Malha fechada de controle de velocidade de uma roda', { fw: 'bold' });
  const y = 90;
  b += tx(28, y + 4, 'r[k]', { fs: 14, fw: 'bold' }) + arrow(64, y, 110, y);
  b += ci(128, y, 18, { fill: '#fff' }) + tx(119, y - 24, '+', { fw: 'bold' }) + tx(133, y + 40, '−', { fw: 'bold', fs: 16 });
  b += ln(116, y - 12, 140, y + 12, { sw: 1.4 }) + ln(116, y + 12, 140, y - 12, { sw: 1.4 });
  b += arrow(146, y, 190, y) + tx(168, y - 10, 'e[k]', { anchor: 'middle', fs: 12, fw: 'bold' });
  b += rc(190, y - 34, 190, 68, { fill: '#e8f0fe', stroke: '#0b5394', sw: 2, rx: 6 }) + tx(285, y - 10, 'Controlador PID', { anchor: 'middle', fw: 'bold' }) + tx(285, y + 8, 'Kp = 2,0   Ki = 1,5   Kd = 0,4', { anchor: 'middle', fs: 12 }) + tx(285, y + 25, 'período de amostragem Ts = 0,1 s', { anchor: 'middle', fs: 11, fill: '#444' });
  b += arrow(380, y, 430, y) + tx(405, y - 10, 'u[k]', { anchor: 'middle', fs: 12, fw: 'bold' });
  b += box(500, y, 130, 56, 'Motor + roda\n(planta)', { fs: 12 });
  b += arrow(565, y, 640, y) + dot(610, y) + tx(660, y + 4, 'y[k]', { fw: 'bold', fs: 14 });
  b += pl([[610, y], [610, y + 80], [128, y + 80]], { sw: 2 }) + arrow(128, y + 80, 128, y + 18, { sw: 2 });
  b += box(370, y + 80, 140, 34, 'Encoder + filtro', { fs: 12, fill: '#f3f3f3' });
  // tabela
  const tx0 = 120, ty0 = 215, cw = 110, rh = 28;
  b += tx(20, ty0 - 12, 'Erro medido nas quatro primeiras amostras:', { fw: 'bold', fs: 12 });
  ['k', 'e[k]'].forEach((h, r) => {
    b += rc(tx0 - 100, ty0 + r * rh, 100, rh, { fill: '#d9e2f3', stroke: '#111', sw: 1.2 }) + tx(tx0 - 50, ty0 + r * rh + 19, h === 'k' ? 'amostra k' : 'erro e[k]', { anchor: 'middle', fw: 'bold', fs: 12 });
    [0, 1, 2, 3].forEach(k => { b += rc(tx0 + k * cw, ty0 + r * rh, cw, rh, { fill: '#fff', stroke: '#111', sw: 1 }) + tx(tx0 + k * cw + cw / 2, ty0 + r * rh + 19, r === 0 ? String(k) : pt(e[k], 1), { anchor: 'middle', fs: 13 }); });
  });
  b += tx(20, ty0 + 2 * rh + 28, 'Convenção: I[k] = Ts·(e[0] + … + e[k])  (soma retangular)      D[k] = (e[k] − e[k−1]) / Ts  (diferença regressiva)', { fs: 11, fill: '#444' });
  const fig = svg(720, 330, b, 'Diagrama de blocos de malha fechada com controlador PID, planta motor e encoder, e tabela com erros nas amostras 0 a 3');

  Q.push({
    id: 'ROB-03', disciplina: 'Robótica', assunto: 'Controle PID discreto — termos proporcional, integral e derivativo',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'O controlador PID da figura regula a velocidade de uma roda e é implementado em um microcontrolador com a lei discreta u[k] = Kp·e[k] + Ki·I[k] + Kd·D[k], usando as convenções indicadas. O integrador começa zerado em k = 0 e não há saturação nem anti-windup. Qual é o valor da saída de controle u[3]?',
    imagem: { svg: fig, alt: 'Diagrama de blocos com somador, PID, planta e encoder em realimentação, e tabela de erros e[0..3] = 0; 1,0; 0,6; 0,2', legenda: 'Figura — malha de controle e erros amostrados.' },
    formula: 'u[k] = Kp·e[k] + Ki·Ts·Σ e[i] + Kd·(e[k] − e[k−1])/Ts',
    correta: pt(u, 2),
    erradas: [pt(uA, 2), pt(uB, 2), pt(uC, 2), pt(uD, 2)],
    resolucao: [
      'Termo proporcional: Kp·e[3] = 2,0 × 0,2 = 0,40.',
      `Termo integral: soma dos erros = 0 + 1,0 + 0,6 + 0,2 = ${pt(S, 1)}; I[3] = Ts·soma = 0,1 × ${pt(S, 1)} = ${pt(Ts * S, 2)}; Ki·I[3] = 1,5 × ${pt(Ts * S, 2)} = ${pt(Ki * Ts * S, 2)}.`,
      'Termo derivativo: D[3] = (0,2 − 0,6)/0,1 = −4,0; Kd·D[3] = 0,4 × (−4,0) = −1,60.',
      `u[3] = 0,40 + ${pt(Ki * Ts * S, 2)} − 1,60 = ${pt(u, 2)}.`
    ],
    formulas: ['P = Kp·e[k]', 'I[k] = Ts·Σ e[i]', 'D[k] = (e[k] − e[k−1])/Ts'],
    explicacao: `Esquecer Ts no integrador dá ${pt(uA, 2)}; esquecer a divisão por Ts na derivada dá ${pt(uB, 2)}; trocar o sinal da diferença dá ${pt(uC, 2)}; considerar só o termo derivativo dá ${pt(uD, 2)}. Note que o erro decrescente produz um termo derivativo negativo, que reduz a ação de controle (efeito de amortecimento).`,
    referencias: [REF_OGATA + ' (controladores PID).', REF_ASTROM]
  });
}

// ------------------------------------------------------------------ ROB-04 comunicação serial — vazão (muito difícil)
{
  const baud = 115200, bitsPorByte = 1 + 8 + 1 + 2;
  const imu = 2 + 12 + 1, enc = 1 + 4 + 4, tot = imu + enc;
  assert(tot === 24);
  const f = baud / (tot * bitsPorByte);
  assert(Math.abs(f - 400) < 1e-9);
  const f8n1 = baud / (tot * 10), f8e1 = baud / (tot * 11), fImu = baud / (imu * bitsPorByte), f9 = baud / (tot * 9);
  assert(new Set([f, f8n1, f8e1, fImu, f9].map(v => Math.floor(v))).size === 5);

  let b = '';
  b += tx(20, 22, 'ESP32 → computador via UART2: 115200 baud, 8 bits de dados, paridade par, 2 bits de parada', { fw: 'bold', fs: 13 });
  // quadro UART
  const fx = 30, fy = 50, fh = 36;
  const seg = [['START', 1, '#d9ead3'], ['D0 … D7', 8, '#cfe2f3'], ['PAR', 1, '#fff2cc'], ['STOP 1', 1, '#f4cccc'], ['STOP 2', 1, '#f4cccc']];
  let xx = fx; const u = 38;
  const widths = [1, 8, 1, 1, 1];
  seg.forEach((s, i) => {
    const w = (i === 1 ? 8 * u * 0.55 : u * (i === 0 ? 1.15 : 1.05)) + (i === 1 ? 0 : 6);
    b += rc(xx, fy, w, fh, { fill: s[2], stroke: '#111', sw: 1.4 }) + tx(xx + w / 2, fy + 22, s[0], { anchor: 'middle', fs: i === 1 ? 13 : 11, fw: 'bold' });
    xx += w;
  });
  b += tx(xx + 12, fy + 22, '= 1 byte (um caractere serial)', { fs: 12, fill: '#444' });
  b += tx(fx, fy + 62, 'Cada ciclo de telemetria envia dois pacotes em sequência, sem intervalo entre bytes:', { fs: 12, fw: 'bold' });
  // pacote IMU
  const py1 = 138;
  b += tx(fx, py1 - 8, 'Pacote IMU (15 bytes)', { fs: 12, fw: 'bold', fill: '#0b5394' });
  const imuF = [['0xAA', 1, '#e1d5e7'], ['0x55', 1, '#e1d5e7'], ['ax', 2, '#cfe2f3'], ['ay', 2, '#cfe2f3'], ['az', 2, '#cfe2f3'], ['gx', 2, '#d9ead3'], ['gy', 2, '#d9ead3'], ['gz', 2, '#d9ead3'], ['CRC', 1, '#fff2cc']];
  xx = fx; const bw = 36;
  imuF.forEach(s => { const w = s[1] * bw; b += rc(xx, py1, w, 32, { fill: s[2], stroke: '#111', sw: 1.2 }) + tx(xx + w / 2, py1 + 21, s[0], { anchor: 'middle', fs: 12 }); xx += w; });
  b += tx(xx + 10, py1 + 21, '2 cabeçalho + 6×int16 + 1 checksum', { fs: 11, fill: '#444' });
  // pacote encoder
  const py2 = 214;
  b += tx(fx, py2 - 8, 'Pacote encoders (9 bytes)', { fs: 12, fw: 'bold', fill: '#0b5394' });
  const encF = [['0xA5', 1, '#e1d5e7'], ['esquerda (int32)', 4, '#cfe2f3'], ['direita (int32)', 4, '#d9ead3']];
  xx = fx;
  encF.forEach(s => { const w = s[1] * bw; b += rc(xx, py2, w, 32, { fill: s[2], stroke: '#111', sw: 1.2 }) + tx(xx + w / 2, py2 + 21, s[0], { anchor: 'middle', fs: 11 }); xx += w; });
  b += tx(xx + 10, py2 + 21, '1 cabeçalho + 2×int32', { fs: 11, fill: '#444' });
  b += tx(fx, 290, 'Cada byte transmitido ocupa um quadro UART completo (mostrado acima). Baud rate = bits por segundo no fio.', { fs: 12, fill: '#444' });
  const fig = svg(800, 310, b, 'Quadro UART com bit de início, oito de dados, paridade e dois de parada, e dois pacotes de telemetria de 15 e 9 bytes');

  Q.push({
    id: 'ROB-04', disciplina: 'Robótica', assunto: 'Comunicação serial (UART) e microcontrolador ESP32 — vazão e taxa máxima de telemetria',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'Um robô baseado em ESP32 envia telemetria pela UART2 configurada como na figura. A cada ciclo de controle são enviados os dois pacotes mostrados, um logo após o outro, sem intervalos. Desprezando latências de software, qual é a frequência máxima sustentável de ciclos de telemetria?',
    imagem: { svg: fig, alt: 'Quadro UART com 12 bits por byte e dois pacotes de 15 e 9 bytes', legenda: 'Figura — formato do quadro UART e dos pacotes de telemetria.' },
    formula: 'bits por byte = start + dados + paridade + stop     f_máx = baud / (bytes por ciclo × bits por byte)',
    correta: `${pt(f, 0)} Hz`,
    erradas: [`${pt(f8n1, 0)} Hz`, `≈ ${pt(Math.floor(f8e1), 0)} Hz`, `${pt(fImu, 0)} Hz`, `≈ ${pt(Math.floor(f9), 0)} Hz`],
    resolucao: [
      'Quadro por byte: 1 bit de start + 8 bits de dados + 1 bit de paridade + 2 bits de stop = 12 bits.',
      'Bytes por ciclo: pacote IMU = 2 + 6·2 + 1 = 15 bytes; pacote de encoders = 1 + 2·4 = 9 bytes; total = 24 bytes.',
      'Bits por ciclo: 24 × 12 = 288 bits.',
      `Frequência máxima: 115200 / 288 = ${pt(f, 0)} ciclos por segundo.`,
      'A taxa de 115200 baud conta TODOS os bits no fio, inclusive start, paridade e stop; por isso a vazão útil é menor que 115200/8 bytes por segundo.'
    ],
    formulas: ['bits/byte = 1 + 8 + 1 + 2 = 12', 'f_máx = 115200/(24·12) = 400 Hz'],
    explicacao: `${pt(f8n1, 0)} Hz corresponde ao formato 8N1 (10 bits/byte); ≈ ${pt(Math.floor(f8e1), 0)} Hz, a 8E1 com um stop (11 bits); ${pt(fImu, 0)} Hz considera apenas o pacote IMU; ≈ ${pt(Math.floor(f9), 0)} Hz esquece os bits de paridade e de stop (9 bits). O formato do quadro, mostrado na figura, é parte essencial da informação.`,
    referencias: [REF_ESP, REF_TANENBAUM]
  });
}

// ------------------------------------------------------------------ ROB-05 cinemática inversa de braço planar 2R (muito difícil)
{
  const L1 = 0.30, L2 = 0.20, tx_ = 0.30, ty_ = 0.30;
  const r2 = tx_ ** 2 + ty_ ** 2;
  const c2 = (r2 - L1 ** 2 - L2 ** 2) / (2 * L1 * L2);
  const th2 = Math.acos(c2);
  const corr = Math.atan2(L2 * Math.sin(th2), L1 + L2 * Math.cos(th2));
  const th1 = Math.atan2(ty_, tx_) - corr;
  // cinemática direta para conferir
  const fk = (a, b2) => [L1 * Math.cos(a) + L2 * Math.cos(a + b2), L1 * Math.sin(a) + L2 * Math.sin(a + b2)];
  const p = fk(th1, th2);
  assert(Math.abs(p[0] - 0.3) < 1e-12 && Math.abs(p[1] - 0.3) < 1e-12);
  const th1m = Math.atan2(ty_, tx_) + corr, th2m = -th2; // solução espelhada
  const pm = fk(th1m, th2m); assert(Math.abs(pm[0] - 0.3) < 1e-12 && Math.abs(pm[1] - 0.3) < 1e-12);
  // erros
  const c2w = (r2 - L1 ** 2 - L2 ** 2) / (L1 * L2), th2w = Math.acos(c2w);
  const th1w = Math.atan2(ty_, tx_) - Math.atan2(L2 * Math.sin(th2w), L1 + L2 * Math.cos(th2w));
  const abs2 = th1 + th2;
  assert(deg(th1).toFixed(1) === '19.6' && deg(th2).toFixed(1) === '65.4');

  const O = [70, 330], S = 700;
  const P = (x, y) => [O[0] + S * x, O[1] - S * y];
  const e = P(L1 * Math.cos(th1), L1 * Math.sin(th1)), tg = P(tx_, ty_);
  let b = '';
  b += arrow(30, O[1], 420, O[1], { sw: 1.6 }) + arrow(O[0], 360, O[0], 40, { sw: 1.6 }) + tx(424, O[1] + 4, 'x') + tx(O[0] + 8, 38, 'y');
  b += ln(O[0], O[1], tg[0], tg[1], { stroke: '#888', sw: 1.4, dash: '6 4' }) + tx((O[0] + tg[0]) / 2 - 12, (O[1] + tg[1]) / 2 - 8, 'r', { anchor: 'end', fill: '#666', fs: 12 });
  const ext = [e[0] + (e[0] - O[0]) * 0.45, e[1] + (e[1] - O[1]) * 0.45];
  b += ln(e[0], e[1], ext[0], ext[1], { stroke: '#888', sw: 1.2, dash: '4 3' });
  b += ln(O[0], O[1], e[0], e[1], { stroke: '#0b5394', sw: 7 }) + ln(e[0], e[1], tg[0], tg[1], { stroke: '#b03a2e', sw: 7 });
  b += ci(O[0], O[1], 9, { fill: '#fff', sw: 2.4 }) + ci(e[0], e[1], 8, { fill: '#fff', sw: 2.4 });
  b += ci(tg[0], tg[1], 7, { fill: '#2e7d32', stroke: '#1b5e20', sw: 1.6 });
  b += tx(tg[0] + 12, tg[1] - 6, 'alvo (0,30; 0,30) m', { fw: 'bold', fill: '#1b5e20', fs: 12 });
  b += tx(e[0] + 4, e[1] + 24, 'cotovelo', { fs: 12 }) + tx(O[0] - 10, O[1] + 20, 'base (0, 0)', { anchor: 'end', fs: 12 });
  // arcos
  const arc = (cx, cy, r, a0, a1, col) => {
    const A = [cx + r * Math.cos(a0), cy - r * Math.sin(a0)], B2 = [cx + r * Math.cos(a1), cy - r * Math.sin(a1)];
    return path(`M ${A[0]} ${A[1]} A ${r} ${r} 0 0 0 ${B2[0]} ${B2[1]}`, { fill: 'none', stroke: col, sw: 2 });
  };
  b += arc(O[0], O[1], 70, 0, th1, '#0b5394') + tx(O[0] + 78, O[1] - 8, 'θ₁', { fill: '#0b5394', fw: 'bold', fs: 15 });
  b += arc(e[0], e[1], 52, th1, th1 + th2, '#b03a2e') + tx(e[0] + 34, e[1] - 50, 'θ₂', { fill: '#b03a2e', fw: 'bold', fs: 15 });
  b += tx(235, O[1] - 8, 'L₁ = 0,30 m', { fill: '#0b5394', fw: 'bold', fs: 12, anchor: 'middle' });
  b += tx(e[0] + 56, (e[1] + tg[1]) / 2 + 24, 'L₂ = 0,20 m', { fill: '#b03a2e', fw: 'bold', fs: 12 });
  b += tx(20, 376, 'θ₁: ângulo do elo 1 com o eixo x.   θ₂: ângulo do elo 2 relativo ao prolongamento do elo 1.', { fs: 11, fill: '#444' });
  const fig = svg(560, 390, b, 'Braço planar de dois elos com base na origem, elo 1 de 0,30 m, elo 2 de 0,20 m, alvo em 0,30 e 0,30 metro, e ângulos theta 1 e theta 2');

  const fmtPair = (a, c) => `θ₁ ≈ ${pt(deg(a), 1)}°, θ₂ ≈ ${pt(deg(c), 1)}°`.replace('≈ -', '≈ −');
  Q.push({
    id: 'ROB-05', disciplina: 'Robótica', assunto: 'Cinemática inversa — braço planar de dois elos (soluções cotovelo +/−)',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'O braço planar da figura tem dois elos de comprimentos L₁ = 0,30 m e L₂ = 0,20 m e deve posicionar o efetuador no ponto-alvo (0,30; 0,30) m. A figura mostra a configuração com θ₂ > 0 (o elo 2 gira no sentido anti-horário em relação ao prolongamento do elo 1). Quais ângulos de junta produzem essa configuração?',
    imagem: { svg: fig, alt: 'Braço de dois elos com ângulos theta1 e theta2 e alvo em (0,30; 0,30) m', legenda: 'Figura — braço planar 2R, com θ₁ medido a partir do eixo x e θ₂ relativo ao elo 1.' },
    formula: 'cos θ₂ = (x² + y² − L₁² − L₂²)/(2·L₁·L₂)     θ₁ = atan2(y, x) − atan2(L₂·sen θ₂, L₁ + L₂·cos θ₂)',
    correta: fmtPair(th1, th2),
    erradas: [fmtPair(th1m, th2m), fmtPair(th1w, th2w), `θ₁ ≈ ${pt(deg(th1), 1)}°, θ₂ ≈ ${pt(deg(abs2), 1)}°`, `θ₁ ≈ 45,0°, θ₂ ≈ ${pt(deg(th2), 1)}°`],
    resolucao: [
      'Distância ao alvo: x² + y² = 0,09 + 0,09 = 0,18 m². Alcance: √0,18 ≈ 0,424 m, entre |L₁ − L₂| = 0,10 e L₁ + L₂ = 0,50 → o alvo é alcançável.',
      `Lei dos cossenos para o cotovelo: cos θ₂ = (0,18 − 0,09 − 0,04)/(2·0,30·0,20) = 0,05/0,12 ≈ ${pt(c2, 4)}.`,
      `Como a figura tem θ₂ > 0: θ₂ = arccos(${pt(c2, 4)}) ≈ ${pt(deg(th2), 1)}°.`,
      `Correção angular: atan2(L₂·sen θ₂, L₁ + L₂·cos θ₂) = atan2(${pt(L2 * Math.sin(th2), 4)}, ${pt(L1 + L2 * Math.cos(th2), 4)}) ≈ ${pt(deg(corr), 1)}°.`,
      `θ₁ = atan2(0,30; 0,30) − ${pt(deg(corr), 1)}° = 45,0° − ${pt(deg(corr), 1)}° ≈ ${pt(deg(th1), 1)}°.`,
      'Conferência pela cinemática direta: x = 0,30·cos θ₁ + 0,20·cos(θ₁ + θ₂) = 0,30 e y = 0,30·sen θ₁ + 0,20·sen(θ₁ + θ₂) = 0,30 (verificado numericamente).',
      `A solução espelhada (θ₂ < 0) também atinge o alvo: θ₁ ≈ ${pt(deg(th1m), 1)}°, θ₂ ≈ ${pt(deg(th2m), 1)}°, mas corresponde ao outro cotovelo e não à configuração da figura.`
    ],
    formulas: ['cos θ₂ = (r² − L₁² − L₂²)/(2L₁L₂)', 'θ₁ = atan2(y, x) − atan2(L₂ sen θ₂, L₁ + L₂ cos θ₂)', 'x = L₁cos θ₁ + L₂cos(θ₁ + θ₂)'],
    explicacao: `Há duas soluções para o mesmo ponto (cotovelo + e −); o enunciado fixa a primeira pelo sinal de θ₂. Respostas erradas: a solução espelhada; usar a lei dos cossenos sem o fator 2 (${fmtPair(th1w, th2w)}); confundir θ₂ relativo com o ângulo absoluto do elo 2 (${pt(deg(abs2), 1)}°); e esquecer a correção em θ₁ (45,0°).`,
    referencias: [REF_CRAIG + ' (cinemática inversa).', REF_SICILIANO]
  });
}

// ------------------------------------------------------------------ ROB-06 fluxograma de robô seguidor de linha (muito difícil)
{
  const leituras = [
    { d: 50, E: 0, C: 1, D: 0 }, { d: 50, E: 1, C: 0, D: 0 }, { d: 15, E: 0, C: 1, D: 0 }, { d: 50, E: 0, C: 0, D: 0 }, { d: 50, E: 0, C: 0, D: 0 },
    { d: 50, E: 1, C: 1, D: 1 }, { d: 50, E: 0, C: 0, D: 1 }, { d: 50, E: 0, C: 0, D: 0 }, { d: 50, E: 0, C: 0, D: 0 }, { d: 50, E: 0, C: 0, D: 0 }
  ];
  function sim(v = {}) {
    const lim = v.lim === undefined ? 2 : v.lim; let lost = 0; const out = [];
    for (const r of leituras) {
      if (!v.ignoraObstaculo && r.d < 20) { out.push('O'); continue; }
      const seq = v.eAntes ? [['E', 'L'], ['C', 'F'], ['D', 'R']] : [['C', 'F'], ['E', 'L'], ['D', 'R']];
      let a = null;
      for (const [s, ac] of seq) if (r[s]) { a = ac; break; }
      if (a) { out.push(a); if (!v.semReset) lost = 0; continue; }
      if (lost < lim) { lost++; out.push('S'); } else { out.push('X'); break; }
    }
    return out.join(' ');
  }
  const certa = sim(), wObs = sim({ ignoraObstaculo: true }), wReset = sim({ semReset: true }), wPrio = sim({ eAntes: true }), wLim = sim({ lim: 3 });
  assert.strictEqual(certa, 'F L O S S F R S S X');
  assert.strictEqual(wObs, 'F L F S S F R S S X'); assert.strictEqual(wReset, 'F L O S S F R X');
  assert.strictEqual(wPrio, 'F L O S S L R S S X'); assert.strictEqual(wLim, 'F L O S S F R S S S');
  assert.strictEqual(new Set([certa, wObs, wReset, wPrio, wLim]).size, 5);

  let b = '';
  const xa = 130, xb = 340, xl = 460, bwid = 170;
  b += tx(20, 20, 'Algoritmo do robô seguidor de linha (executado a cada leitura)', { fw: 'bold' });
  b += box(xa, 50, 110, 32, 'Início', { rx: 16, fill: '#d9ead3' }) + arrow(xa, 66, xa, 90);
  b += box(xa, 112, 190, 44, 'Ler d (ultrassom, cm)\ne sensores E, C, D', { fs: 12 }) + arrow(xa, 134, xa, 158);
  const ys = [190, 280, 370, 460, 550];
  const rot = ['d < 20 ?', 'C = 1 ?', 'E = 1 ?', 'D = 1 ?', 'perdido < 2 ?'];
  const acts = ['O: parar e girar\n90° à direita', 'F: avançar\nperdido ← 0', 'L: virar à esquerda\nperdido ← 0', 'R: virar à direita\nperdido ← 0', 'S: perdido ← perdido+1\ne girar à esquerda'];
  ys.forEach((y, i) => {
    b += diamond(xa, y, 150, 62, rot[i], { fs: 12 });
    b += arrow(xa + 75, y, xb - bwid / 2, y) + tx(xa + 82, y - 6, 'sim', { fs: 11, fill: '#2e7d32', fw: 'bold' });
    b += box(xb, y, bwid, 44, acts[i], { fs: 11, fill: i === 0 ? '#fde9d9' : '#e8f0fe' });
    b += ln(xb + bwid / 2, y, xl, y, { sw: 1.6 });
    if (i < 4) b += arrow(xa, y + 31, xa, ys[i + 1] - 31) + tx(xa + 6, y + 46, 'não', { fs: 11, fill: '#b03a2e', fw: 'bold' });
  });
  b += ln(xl, ys[4], xl, 112, { sw: 1.6 }) + arrow(xl, 112, xa + 95, 112);
  b += arrow(xa, ys[4] + 31, xa, 625) + tx(xa + 6, ys[4] + 46, 'não', { fs: 11, fill: '#b03a2e', fw: 'bold' });
  b += box(xa, 645, 190, 36, 'X: parar definitivamente', { fs: 12, fill: '#f4cccc' });
  b += tx(xl + 10, 330, 'volta a\n“Ler”', { fs: 11, fill: '#444' });
  // tabela
  const tx0 = 520, ty0 = 50, cw = [44, 56, 44, 44, 44], rh = 27, hd = ['k', 'd (cm)', 'E', 'C', 'D'];
  b += tx(tx0, ty0 - 12, 'Leituras (perdido começa em 0)', { fw: 'bold', fs: 12 });
  let xx = tx0; hd.forEach((h, i) => { b += rc(xx, ty0, cw[i], rh, { fill: '#d9e2f3', stroke: '#111', sw: 1.2 }) + tx(xx + cw[i] / 2, ty0 + 18, h, { anchor: 'middle', fw: 'bold', fs: 12 }); xx += cw[i]; });
  leituras.forEach((r, j) => { xx = tx0; [j + 1, r.d, r.E, r.C, r.D].forEach((c, i) => { b += rc(xx, ty0 + rh * (j + 1), cw[i], rh, { fill: r.d < 20 && i === 1 ? '#fde9d9' : '#fff', stroke: '#111', sw: 1 }) + tx(xx + cw[i] / 2, ty0 + rh * (j + 1) + 18, String(c), { anchor: 'middle', fs: 12 }); xx += cw[i]; }); });
  b += tx(tx0, ty0 + rh * 11 + 22, 'E, C, D = 1: sensor sobre a linha.\nTestes feitos na ordem do fluxograma.', { fs: 11, fill: '#444' });
  const fig = svg(780, 690, b, 'Fluxograma de decisão de um robô seguidor de linha com sensor ultrassônico e três sensores de linha, e tabela de dez leituras');

  Q.push({
    id: 'ROB-06', disciplina: 'Robótica', assunto: 'Sistemas autônomos — interpretação de fluxograma e máquina de decisão com estado',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'O robô executa o algoritmo do fluxograma uma vez para cada uma das dez leituras da tabela, em ordem (k = 1 a 10). O estado “perdido” é mantido entre as leituras. Qual é a sequência de ações executadas? (Se o robô executar X, ele para e as leituras seguintes não são processadas.)',
    imagem: { svg: fig, alt: 'Fluxograma com testes d<20, C=1, E=1, D=1 e perdido<2, e tabela de dez leituras', legenda: 'Figura — fluxograma de decisão e leituras dos sensores (a coluna d em destaque indica obstáculo).' },
    correta: certa,
    erradas: [wObs, wReset, wPrio, wLim],
    resolucao: [
      'k=1: d=50 (sem obstáculo); C=1 → F; perdido = 0.',
      'k=2: C=0, E=1 → L; perdido = 0.',
      'k=3: d=15 < 20 → ação O (o primeiro teste desvia o fluxo; os sensores de linha nem são consultados, apesar de C=1). perdido não muda.',
      'k=4: sem obstáculo e sem linha (E=C=D=0): perdido = 0 < 2 → S, perdido = 1.',
      'k=5: idem: perdido = 1 < 2 → S, perdido = 2.',
      'k=6: E=C=D=1: o teste de C vem primeiro → F; perdido volta a 0.',
      'k=7: C=0, E=0, D=1 → R; perdido = 0.',
      'k=8: sem linha: perdido = 0 < 2 → S (1). k=9: S (2).',
      'k=10: sem linha: perdido = 2, e 2 < 2 é falso → X: o robô para.',
      'Sequência: F L O S S F R S S X (confirmada por simulação do algoritmo).'
    ],
    formulas: [],
    explicacao: 'Cada alternativa errada corresponde a uma leitura incorreta do fluxograma: ignorar a prioridade do teste de obstáculo (F no lugar de O em k=3), não zerar “perdido” quando a linha é reencontrada (o robô para em k=8), inverter a prioridade entre E e C (L no lugar de F em k=6) ou usar limite 3 em lugar de 2 (S no lugar de X em k=10).',
    referencias: [REF_SIEGWART + ' (arquiteturas de controle reativo).', REF_SICILIANO]
  });
}

module.exports = Q;
