// Caderno da aula (V18, docs/plano-caderno.md): a grade de 1280×720 vira uma folha e nenhuma folha é apagada.
// Mesmas regras do espelho do agente (agente/quadro_estado.py):
// - id novo vai para a ÚLTIMA folha (não para a folha antiga em foco); se colide com outro id ou não cabe,
//   abre folha nova no fim. O foco vai para onde o desenho entrou;
// - id conhecido corrige no lugar, na folha onde está, sem apagar vizinho (área pedida ocupada: fica a antiga);
// - seta e destaque vão para a folha mais nova que tem os alvos; sem ela, não entram;
// - limpar_quadro vai para o fim: abre folha limpa (ou foca a última, se já está vazia);
// - focar_pagina {pagina} muda só o foco (1-based). A folha em foco é a que o Meet mostra;
// - estado_completo {pagina?} é a foto de UMA folha (sem pagina: folha 1). Troca só essa folha, cria as que faltam
//   antes dela, preserva todas as outras e nunca abre folha: o que não couber na foto é descartado;
// - desenhar {pagina} é pacote de reposição dessa folha (foto dividida em vários pacotes): entra nela, nunca abre folha.
// Lógica pura, testada em web/tests/quadro/caderno.test.mjs.
import {
  CELULAS_DA_AREA,
  MAX_ELEMENTOS,
  MAX_PAGINAS,
  ORDEM_AUTOMATICA,
  SOBREPOSTOS,
  celulasOcupadas,
  estadoInicial,
  removerIds,
  validarEvento,
} from "./estado";
import type { Area, Elemento, EstadoCaderno, EstadoQuadro, EventoQuadro } from "./tipos";

export const estadoCadernoInicial = (): EstadoCaderno => ({ folhas: [estadoInicial()], atual: 0, ultimoSeq: -1 });

/** A folha que o Meet mostra (e a que a sala segue quando o aluno está ao vivo). */
export const folhaEmFoco = (c: EstadoCaderno): EstadoQuadro =>
  c.folhas[c.atual] ?? c.folhas[c.folhas.length - 1] ?? estadoInicial();

const ultima = (c: EstadoCaderno) => c.folhas.length - 1;
const temId = (f: EstadoQuadro, id: string) => f.elementos.some((e) => e.elemento.id === id);
const principal = (f: EstadoQuadro, id: string) => f.elementos.some((e) => e.elemento.id === id && e.area !== null);

/** Índice 0-based de uma `pagina` 1-based dentro do teto, ou null (o evento é ignorado). */
const indicePagina = (p: unknown): number | null =>
  typeof p === "number" && Number.isInteger(p) && p >= 1 && p <= MAX_PAGINAS ? p - 1 : null;

/** Folha mais nova (da última para a primeira) que tem o id. */
function folhaDoId(c: EstadoCaderno, id: string): number {
  for (let i = ultima(c); i >= 0; i--) if (temId(c.folhas[i], id)) return i;
  return -1;
}

const trocar = (c: EstadoCaderno, i: number, folha: EstadoQuadro): EstadoCaderno => ({
  ...c,
  folhas: c.folhas.map((f, k) => (k === i ? folha : f)),
  atual: i,
});

const folhaLimpa = (modelo: EstadoQuadro): EstadoQuadro => ({
  ...estadoInicial(),
  roteiro: modelo.roteiro,
  preferencias: modelo.preferencias,
});

/** Cria folhas vazias até existir o índice `i` (já limitado pelo teto). Não mexe no foco. */
function garantirFolha(c: EstadoCaderno, i: number): EstadoCaderno {
  if (i <= ultima(c)) return c;
  const modelo = c.folhas[ultima(c)] ?? estadoInicial();
  const novas = Array.from({ length: i - ultima(c) }, () => folhaLimpa(modelo));
  return { ...c, folhas: [...c.folhas, ...novas] };
}

/** Área onde o id novo entra sem cobrir ninguém desta folha, ou null. */
function areaLivre(el: Elemento, folha: EstadoQuadro): Area | null {
  if (folha.elementos.filter((e) => e.area !== null).length >= MAX_ELEMENTOS) return null;
  const ocupadas = celulasOcupadas(folha.elementos);
  if (el.area) return CELULAS_DA_AREA[el.area].some((cel) => ocupadas.has(cel)) ? null : el.area;
  if (el.tipo === "titulo") return ocupadas.has("topo") ? null : "topo";
  return ORDEM_AUTOMATICA.find((cel) => !ocupadas.has(cel)) ?? null;
}

const anexar = (f: EstadoQuadro, el: Elemento, area: Area | null): EstadoQuadro =>
  ({ ...f, elementos: [...f.elementos, { elemento: el, area, ordem: f.contador }], contador: f.contador + 1 });

/** Mesmo id: troca o conteúdo no lugar. Muda de área só se a nova área estiver livre; nunca tira vizinho. */
function corrigir(folha: EstadoQuadro, el: Elemento): EstadoQuadro {
  const antigo = folha.elementos.find((e) => e.elemento.id === el.id);
  let area = antigo?.area ?? null;
  if (area !== null && el.area && el.area !== area) {
    const outros = celulasOcupadas(folha.elementos.filter((e) => e.elemento.id !== el.id));
    if (!CELULAS_DA_AREA[el.area].some((cel) => outros.has(cel))) area = el.area;
  }
  const elementos = folha.elementos.map((e) => (e.elemento.id === el.id ? { elemento: el, area, ordem: folha.contador } : e));
  return { ...folha, elementos: removerIds(elementos, new Set()), contador: folha.contador + 1 };
}

const semId = (c: EstadoCaderno, i: number, id: string): EstadoCaderno =>
  ({ ...c, folhas: c.folhas.map((f, k) => (k === i ? { ...f, elementos: removerIds(f.elementos, new Set([id])) } : f)) });

/**
 * Coloca um elemento no caderno. `fixa`: índice da folha de um pacote de reposição; aí o elemento entra
 * nessa folha ou é descartado, e nunca abre folha.
 */
function colocar(c: EstadoCaderno, el: Elemento, fixa?: number): EstadoCaderno {
  const onde = folhaDoId(c, el.id);

  if (el.tipo === "seta" || el.tipo === "destaque") {
    if (onde >= 0) c = semId(c, onde, el.id); // seta/destaque repetido: sai e entra de novo (redesenha)
    const alvos = el.tipo === "seta" ? [el.conteudo.de, el.conteudo.para] : [el.conteudo.alvo];
    const tem = (i: number) => alvos.every((a) => principal(c.folhas[i], a));
    let i = -1;
    if (fixa !== undefined) i = tem(fixa) ? fixa : -1;
    else for (let k = ultima(c); k >= 0 && i < 0; k--) if (tem(k)) i = k;
    return i < 0 ? c : trocar(c, i, anexar(c.folhas[i], el, null));
  }

  if (onde >= 0) {
    const eraPrincipal = principal(c.folhas[onde], el.id);
    if (eraPrincipal && (fixa === undefined || fixa === onde)) return trocar(c, onde, corrigir(c.folhas[onde], el));
    // mudou de natureza (seta virou texto) ou o pacote diz que ele mora em outra folha: sai de onde estava
    c = semId(c, onde, el.id);
  }

  let i = fixa ?? ultima(c);
  let area = areaLivre(el, c.folhas[i]);
  if (area === null) {
    if (fixa !== undefined || c.folhas.length >= MAX_PAGINAS) return c; // não cabe: descartado, ninguém é apagado
    c = garantirFolha(c, ultima(c) + 1);
    i = ultima(c);
    area = areaLivre(el, c.folhas[i]);
    if (area === null) return c;
  }
  return trocar(c, i, anexar(c.folhas[i], el, area));
}

/** Aplica `mudar` em todas as folhas (roteiro e preferências valem para o caderno inteiro, como no agente). */
const emTodas = (c: EstadoCaderno, mudar: (f: EstadoQuadro) => EstadoQuadro): EstadoCaderno =>
  ({ ...c, folhas: c.folhas.map(mudar) });

/** Foto de uma folha: troca só ela, preserva as outras, nunca abre folha nem apaga vizinho dentro da foto. */
function aplicarFoto(c: EstadoCaderno, ev: Extract<EventoQuadro, { tipo: "estado_completo" }>): EstadoCaderno {
  const i = ev.pagina === undefined ? 0 : indicePagina(ev.pagina);
  if (i === null) return c;
  const roteiro = ev.roteiro ?? null;
  const preferencias = ev.preferencias ?? folhaEmFoco(c).preferencias;
  let folha: EstadoQuadro = { ...estadoInicial(), roteiro, preferencias };
  for (const el of ev.elementos) {
    if (temId(folha, el.id)) folha = corrigir(folha, el);
    else if (SOBREPOSTOS.includes(el.tipo)) folha = anexar(folha, el, null);
    else {
      const area = areaLivre(el, folha);
      if (area) folha = anexar(folha, el, area);
    }
  }
  folha = { ...folha, elementos: removerIds(folha.elementos, new Set()) };
  // a foto manda: o mesmo id em outra folha sai de lá (mesmo id = um lugar só)
  const ids = new Set(folha.elementos.map((e) => e.elemento.id));
  c = garantirFolha(c, i);
  const folhas = c.folhas.map((f, k) => {
    if (k === i) return folha;
    const limpa = f.elementos.some((e) => ids.has(e.elemento.id)) ? { ...f, elementos: removerIds(f.elementos, ids) } : f;
    return { ...limpa, roteiro, preferencias: ev.preferencias ? preferencias : limpa.preferencias };
  });
  // a foto completa reinicia a contagem (o agente pode ter reiniciado e recomeçado do 0)
  return { folhas, atual: i, ultimoSeq: typeof ev.seq === "number" ? ev.seq : -1 };
}

export function aplicarEventoCaderno(c: EstadoCaderno, ev: EventoQuadro): EstadoCaderno {
  if (typeof ev.seq === "number") {
    // foto e pacote de reposição (desenhar {pagina}) repetem o que já foi contado: são idempotentes e sempre entram
    const reposicao = ev.tipo === "estado_completo" || (ev.tipo === "desenhar" && ev.pagina !== undefined);
    if (ev.seq <= c.ultimoSeq && !reposicao) return c;
    c = { ...c, ultimoSeq: Math.max(c.ultimoSeq, ev.seq) };
  }
  if (ev.tipo === "visao_geral") {
    const de = indicePagina(ev.de), ate = indicePagina(ev.ate);
    if (de === null || ate === null) return c;
    const fim = Math.min(ate, ultima(c));
    return de <= fim ? { ...c, geral: [de, fim] } : c;
  }
  if (c.geral) c = { ...c, geral: null };
  switch (ev.tipo) {
    case "desenhar": {
      if (ev.pagina === undefined) return ev.elementos.reduce((acc, el) => colocar(acc, el), c);
      const i = indicePagina(ev.pagina);
      if (i === null) return c;
      const depois = ev.elementos.reduce((acc, el) => colocar(acc, el, i), garantirFolha(c, i));
      return { ...depois, atual: i };
    }
    case "destacar":
      return colocar(c, { id: `destaque-${ev.id}`, tipo: "destaque", conteudo: { alvo: ev.id, estilo: ev.estilo } });
    case "limpar_quadro": {
      const fim = c.folhas[ultima(c)];
      if (!fim.elementos.length || c.folhas.length >= MAX_PAGINAS) return { ...c, atual: ultima(c) };
      return { ...garantirFolha(c, ultima(c) + 1), atual: c.folhas.length };
    }
    case "remover": {
      const ids = new Set(ev.ids);
      return { ...c, folhas: c.folhas.map((f) => (ev.ids.some((id) => temId(f, id)) ? { ...f, elementos: removerIds(f.elementos, ids) } : f)) };
    }
    case "roteiro":
      return emTodas(c, (f) => ({ ...f, roteiro: { passos: ev.passos, atual: ev.atual } }));
    case "preferencias":
      return emTodas(c, (f) => ({ ...f, preferencias: { ...f.preferencias, ...ev.preferencias } }));
    case "focar_pagina": {
      // folha que este caderno não tem é ignorada: o agente manda a foto dela (estado_completo {pagina}) junto
      const i = indicePagina(ev.pagina);
      return i !== null && i <= ultima(c) ? { ...c, atual: i } : c;
    }
    case "estado_completo":
      return aplicarFoto(c, ev);
  }
}

/** Redutor do caderno para o useReducer: JSON não confiável; evento inválido deixa o caderno igual. */
export function reduzirCaderno(c: EstadoCaderno, bruto: unknown): EstadoCaderno {
  const ev = validarEvento(bruto);
  if (!ev) {
    console.warn("[quadro] evento ignorado", bruto);
    return c;
  }
  return aplicarEventoCaderno(c, ev);
}

/**
 * Pós-aula: refaz o caderno a partir dos payloads de `quadro_eventos`, na ordem em que foram gravados.
 * Devolve as folhas com conteúdo, cada uma pronta para `<Quadro estado={folha} />`. Lixo é ignorado.
 * O `seq` não filtra aqui: a lista persistida já é a ordem, e o agente pode ter recomeçado a contagem.
 */
export function reconstruirCaderno(eventos: unknown[]): EstadoQuadro[] {
  let c = estadoCadernoInicial();
  for (const bruto of Array.isArray(eventos) ? eventos : []) {
    const ev = validarEvento(bruto);
    if (!ev) continue;
    const semSeq = { ...ev };
    delete semSeq.seq;
    c = aplicarEventoCaderno(c, semSeq);
  }
  return c.folhas.filter((f) => f.elementos.length > 0);
}
