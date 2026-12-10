// Site novo da Diretoria (versão de TESTE, fora dos buscadores): páginas geradas no servidor a partir do banco
// do robô, aberto SÓ PARA LEITURA. Reaproveita as regras do site atual (regras.js) e a montagem das ofertas do
// exportador (Amazon só com nome e link, sem preço, foto nem histórico, até a PA-API).
// Uso: RADAR_DB=/caminho/radar.db PORTA=8790 node servidor/servidor.js
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { montarDados, config } from '../exportador/exportar.js';
import { LOJAS, CATEGORIAS, FAIXAS, reais, desconto, precoComCondicoes, situacao, quandoTexto, filtrarOfertas } from '../regras.js';
import { seloHistorico, mediana } from './historico.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const POR_PAGINA = 36;
config.dias = 90; // o site novo mostra os últimos 90 dias, não só a semana do site atual
config.maxOfertas = 5000;

const db = new DatabaseSync(resolve(RAIZ, process.env.RADAR_DB ?? config.banco), { readOnly: true });
db.exec('pragma busy_timeout = 5000');
const chaveDe = db.prepare('select chave from ofertas where id = ?');
const historicoDe = db.prepare("select dia, preco_cent preco from precos where chave = ? and dia >= date('now', '-90 days') order by dia");

// Os dados mudam a cada coleta do robô; recalcular a cada minuto basta.
let cache = { em: 0, dados: null };
function dados() {
  if (Date.now() - cache.em < 60_000) return cache.dados;
  const d = montarDados(db);
  for (const o of d.ofertas) {
    if (o.loja === 'amazon') continue; // Amazon: histórico de preço é proibido sem a API
    o.serie = historicoDe.all(chaveDe.get(o.id)?.chave ?? '');
    o.seloHist = situacao(o).precoAtual ? seloHistorico(o.preco, o.serie) : null;
  }
  d.porId = new Map(d.ofertas.map((o) => [o.id, o]));
  cache = { em: Date.now(), dados: d };
  return d;
}

const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const diaCurto = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const LINK_LOJA = 'rel="nofollow sponsored noopener"';

function pagina(titulo, corpo, atual = '') {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(titulo)} · A Diretoria</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#101B2D">
<link rel="icon" href="/img/avatar-check.png"><link rel="stylesheet" href="/site.css?v=1"></head><body>
<header class="topo"><div class="topo-dentro"><a class="marca" href="/"><img src="/img/wordmark-azul.png" alt="A Diretoria" width="1256" height="264"></a>
<nav class="menu"><a href="/" ${atual === 'ofertas' ? 'aria-current="page"' : ''}>Ofertas</a><a href="/cupons" ${atual === 'cupons' ? 'aria-current="page"' : ''}>Cupons</a></nav>
<span class="teste">Versão de teste</span></div></header>
<main>${corpo}</main>
<footer class="rodape"><p>Links de afiliado: A Diretoria pode receber comissão pelas compras, sem custo extra para você. Preços e condições podem mudar na loja a qualquer momento.</p>
<p>A Amazon aparece só com o nome e o link do produto: o preço é conferido na própria Amazon.</p></footer></body></html>`;
}

function blocoPreco(o) {
  const p = precoComCondicoes(o);
  if (!p) return '';
  const atual = situacao(o).precoAtual;
  const d = desconto(o);
  return `<p class="preco${atual ? '' : ' antigo'}">${o.de ? `<s>${reais(o.de)}</s> ` : ''}<strong>${reais(p.principal.valor)}</strong>${d ? ` <span class="off">-${d}%</span>` : ''}</p>
<p class="rotulo-preco">${h(p.principal.rotulo)}</p>`;
}

const selo = (s) => (s ? `<span class="selo selo-${s.tipo}">${h(s.texto)}</span>` : '');

function card(o) {
  const nomeLoja = LOJAS[o.loja] ?? o.loja;
  if (o.loja === 'amazon') {
    return `<article class="card card-amazon"><a class="card-foto sem-foto" href="/p/${o.id}" tabindex="-1" aria-hidden="true"><span>${h(nomeLoja)}</span></a>
<div class="card-corpo"><p class="card-loja">${h(nomeLoja)}</p><h2><a href="/p/${o.id}">${h(o.nome)}</a></h2>
<p class="rotulo-preco">Preço conferido na Amazon</p><a class="botao" href="${h(o.link)}" ${LINK_LOJA}>Ver preço na Amazon</a></div></article>`;
  }
  const foto = o.img ? `<img src="${h(o.img)}" alt="" loading="lazy">` : `<span>${h(nomeLoja)}</span>`;
  return `<article class="card"><a class="card-foto${o.img ? '' : ' sem-foto'}" href="/p/${o.id}" tabindex="-1" aria-hidden="true">${foto}</a>
<div class="card-corpo"><p class="card-loja">${h(nomeLoja)}</p><h2><a href="/p/${o.id}">${h(o.nome)}</a></h2>
${blocoPreco(o)}${selo(o.seloHist)}<p class="quando">${h(quandoTexto(o))}</p>
<a class="botao" href="${h(o.link)}" ${LINK_LOJA}>Ver na loja</a></div></article>`;
}

const opcoes = (lista, atual) => Object.entries(lista).map(([v, t]) => `<option value="${h(v)}"${v === atual ? ' selected' : ''}>${h(Array.isArray(t) ? t[0] : t)}</option>`).join('');

function paginaOfertas(q) {
  const d = dados();
  const estado = { anteriores: true, q: q.get('q')?.slice(0, 80) ?? '', loja: q.get('loja') ?? '', categoria: q.get('categoria') ?? '', faixa: q.get('faixa') ?? '', ordem: q.get('ordem') ?? '' };
  let lista = filtrarOfertas(d.ofertas, estado);
  if (estado.ordem === 'selo') lista = lista.filter((o) => o.seloHist?.tipo === 'menor' || o.seloHist?.tipo === 'bom');
  const total = lista.length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const pg = Math.min(paginas, Math.max(1, Math.floor(Number(q.get('pagina'))) || 1));
  const link = (n) => { const p = new URLSearchParams(q); p.set('pagina', String(n)); return `?${h(p)}`; };
  const ordens = { '': 'Mais recentes', desconto: 'Maior desconto', menor: 'Menor preço', selo: 'Abaixo do normal' };
  return pagina('Ofertas', `<section class="abertura"><h1>Ofertas aprovadas</h1>
<p>${total} ${total === 1 ? 'oferta' : 'ofertas'} dos últimos 90 dias, com o histórico de preço de cada uma.</p></section>
<form class="filtros" role="search"><label>Buscar <input name="q" value="${h(estado.q)}" placeholder="Ex.: air fryer"></label>
<label>Loja <select name="loja"><option value="">Todas</option>${opcoes(LOJAS, estado.loja)}</select></label>
<label>Categoria <select name="categoria"><option value="">Todas</option>${opcoes(CATEGORIAS, estado.categoria)}</select></label>
<label>Preço <select name="faixa"><option value="">Qualquer</option>${opcoes(FAIXAS, estado.faixa)}</select></label>
<label>Ordem <select name="ordem">${opcoes(ordens, estado.ordem)}</select></label><button>Filtrar</button></form>
<div class="grade">${lista.slice((pg - 1) * POR_PAGINA, pg * POR_PAGINA).map(card).join('') || '<p>Nenhuma oferta com esses filtros.</p>'}</div>
${paginas > 1 ? `<nav class="paginas" aria-label="Páginas">${pg > 1 ? `<a href="${link(pg - 1)}">Anterior</a>` : ''}<span>Página ${pg} de ${paginas}</span>${pg < paginas ? `<a href="${link(pg + 1)}">Próxima</a>` : ''}</nav>` : ''}`, 'ofertas');
}

// Gráfico do histórico em SVG feito no servidor (sem JavaScript na página).
function grafico(serie) {
  const L = 640, A = 220, m = { e: 64, d: 12, t: 14, b: 28 };
  const valores = serie.map((p) => p.preco);
  const min = Math.min(...valores), max = Math.max(...valores), faixa = max - min || 1;
  const x = (i) => m.e + (serie.length === 1 ? 0 : (i / (serie.length - 1)) * (L - m.e - m.d));
  const y = (v) => m.t + (1 - (v - min) / faixa) * (A - m.t - m.b);
  const med = mediana(valores);
  const pontos = serie.map((p, i) => `${x(i).toFixed(1)},${y(p.preco).toFixed(1)}`).join(' ');
  return `<svg class="grafico" viewBox="0 0 ${L} ${A}" role="img" aria-label="Histórico de preço de ${diaCurto(serie[0].dia)} a ${diaCurto(serie.at(-1).dia)}: menor ${reais(min)}, maior ${reais(max)}, mediana ${reais(med)}">
<line class="g-med" x1="${m.e}" x2="${L - m.d}" y1="${y(med)}" y2="${y(med)}"/>
<text x="${m.e - 6}" y="${y(max) + 4}" text-anchor="end">${reais(max)}</text><text x="${m.e - 6}" y="${y(min) + 4}" text-anchor="end">${reais(min)}</text>
<polyline points="${pontos}"/><circle cx="${x(serie.length - 1)}" cy="${y(serie.at(-1).preco)}" r="4"/>
<text x="${m.e}" y="${A - 8}">${diaCurto(serie[0].dia)}</text><text x="${L - m.d}" y="${A - 8}" text-anchor="end">${diaCurto(serie.at(-1).dia)}</text></svg>`;
}

function paginaProduto(o) {
  const nomeLoja = LOJAS[o.loja] ?? o.loja;
  if (o.loja === 'amazon') {
    return pagina(o.nome, `<p class="voltar"><a href="/">← Ofertas</a></p><article class="produto"><div class="produto-info">
<p class="card-loja">${h(nomeLoja)}</p><h1>${h(o.nome)}</h1><p>O preço, a foto e o histórico deste produto são conferidos na própria Amazon.</p>
<a class="botao" href="${h(o.link)}" ${LINK_LOJA}>Ver preço na Amazon</a></div></article>`);
  }
  const p = precoComCondicoes(o);
  const serie = o.serie ?? [];
  const valores = serie.map((s) => s.preco);
  const historico = serie.length >= 2
    ? `${grafico(serie)}<p class="resumo-hist">Menor: <strong>${reais(Math.min(...valores))}</strong> · Mediana: <strong>${reais(mediana(valores))}</strong> · Maior: <strong>${reais(Math.max(...valores))}</strong> · ${serie.length} dias com preço registrado</p>`
    : '<p>Ainda não há histórico suficiente para este produto. O robô registra um preço por dia.</p>';
  return pagina(o.nome, `<p class="voltar"><a href="/">← Ofertas</a></p><article class="produto">
${o.img ? `<img class="produto-foto" src="${h(o.img)}" alt="">` : ''}<div class="produto-info"><p class="card-loja">${h(nomeLoja)}</p><h1>${h(o.nome)}</h1>
${blocoPreco(o)}${selo(o.seloHist)}<p class="quando">${h(quandoTexto(o))}</p>
${p?.alternativas.length ? `<ul class="alternativas">${p.alternativas.map((a) => `<li>${reais(a.valor)} ${h(a.rotulo)}</li>`).join('')}</ul>` : ''}
${p?.condicoes.length ? `<ul class="condicoes">${p.condicoes.map((c) => `<li>${h(c)}</li>`).join('')}</ul>` : ''}
<a class="botao" href="${h(o.link)}" ${LINK_LOJA}>Ver na loja</a></div></article>
<section class="historico"><h2>Histórico de preço (90 dias)</h2>${historico}</section>`);
}

function paginaCupons() {
  const { cupons } = dados();
  const itens = cupons.map((c) => `<article class="cupom"><p class="card-loja">${h(LOJAS[c.loja] ?? c.loja)}</p><h2>${h(c.titulo)}</h2>
${c.detalhe ? `<p>${h(c.detalhe)}</p>` : ''}<p class="quando">${[c.minimo ? `Compra mínima de ${reais(c.minimo)}` : '', c.teto ? `desconto máximo de ${reais(c.teto)}` : '', c.validade ? `válido até ${h(String(c.validade).slice(0, 10).split('-').reverse().join('/'))}` : ''].filter(Boolean).join(' · ')}</p>
<a class="botao" href="${h(c.link)}" ${LINK_LOJA}>Pegar cupom</a></article>`).join('');
  return pagina('Cupons', `<section class="abertura"><h1>Cupons</h1><p>Cupons publicados nos grupos e ainda válidos. Confira as regras na loja antes de comprar.</p></section>
<div class="grade grade-cupons">${itens || '<p>Nenhum cupom válido agora.</p>'}</div>`, 'cupons');
}

// Arquivos estáticos: só esta lista, nunca um caminho vindo da URL.
const ESTATICOS = {
  '/site.css': 'servidor/site.css', '/img/wordmark-azul.png': 'img/wordmark-azul.png', '/img/avatar-check.png': 'img/avatar-check.png',
  '/fontes/Anton-Regular.woff2': 'fontes/Anton-Regular.woff2', '/fontes/Archivo-VF.woff2': 'fontes/Archivo-VF.woff2',
};
const TIPOS = { '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };

const CABECALHOS = {
  'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self' https:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

export function atender(req, res) {
  const enviar = (status, corpo, tipo = 'text/html; charset=utf-8', extra = {}) => {
    res.writeHead(status, { ...CABECALHOS, 'content-type': tipo, ...extra });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  };
  if (!['GET', 'HEAD'].includes(req.method)) return enviar(405, 'Método não permitido', 'text/plain; charset=utf-8');
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname === '/robots.txt') return enviar(200, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8');
    if (ESTATICOS[url.pathname]) {
      const arq = ESTATICOS[url.pathname];
      return enviar(200, readFileSync(resolve(RAIZ, arq)), TIPOS[extname(arq)], { 'cache-control': 'public, max-age=3600' });
    }
    if (url.pathname === '/') return enviar(200, paginaOfertas(url.searchParams));
    if (url.pathname === '/cupons') return enviar(200, paginaCupons());
    const id = url.pathname.match(/^\/p\/(\d{1,9})$/)?.[1];
    const o = id && dados().porId.get(Number(id));
    if (o) return enviar(200, paginaProduto(o));
    return enviar(404, pagina('Não encontrado', '<section class="abertura"><h1>Página não encontrada</h1><p>A oferta pode ter saído da lista. <a href="/">Ver as ofertas</a></p></section>'));
  } catch (e) {
    console.error(new Date().toISOString(), req.url, e);
    return enviar(500, 'Erro ao montar a página. Tente de novo em instantes.', 'text/plain; charset=utf-8');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.env.PORTA ?? 8790);
  createServer(atender).listen(porta, '127.0.0.1', () => console.log(`site novo em http://127.0.0.1:${porta}`));
}
