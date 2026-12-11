// Site novo da Diretoria (versão de TESTE, fora dos buscadores): páginas geradas no servidor a partir do banco
// do robô, aberto SÓ PARA LEITURA. Reaproveita as regras do site atual (regras.js) e a montagem das ofertas do
// exportador. Amazon com foto e preço lidos pelo robô (decisão do Erick em 10/12/2026: só neste site de teste,
// que não está cadastrado na Amazon nem nos buscadores; o site do GitHub Pages continua só com nome e link).
// Uso: RADAR_DB=/caminho/radar.db PORTA=8790 node servidor/servidor.js
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { montarDados, config } from '../exportador/exportar.js';
import { LOJAS, CATEGORIAS, FAIXAS, linkLoja, reais, desconto, precoComCondicoes, situacao, quandoTexto, filtrarOfertas, haQuanto } from '../regras.js';
import { seloHistorico, mediana } from './historico.js';
import { ESPECIAIS, doEspecial } from './especiais.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const POR_PAGINA = 36;
config.dias = 90; // o site novo mostra os últimos 90 dias, não só a semana do site atual
config.incluirSoSite = true; // e o que as buscas sem destino guardaram só para este site (o GitHub Pages não)
config.maxOfertas = 5000;

const db = new DatabaseSync(resolve(RAIZ, process.env.RADAR_DB ?? config.banco), { readOnly: true });
db.exec('pragma busy_timeout = 5000');
const linhaDe = db.prepare('select chave, preco_cent, preco_original_cent, preco_pix_cent, imagem, coletado, editado_em from ofertas where id = ?');
const iso = (s) => (s ? new Date(`${s.replace(' ', 'T')}Z`).toISOString() : null);
const historicoDe = db.prepare("select dia, preco_cent preco from precos where chave = ? and dia >= date('now', '-90 days') order by dia");

// Os dados mudam a cada coleta do robô; recalcular a cada minuto basta.
let cache = { em: 0, dados: null };
function dados() {
  if (Date.now() - cache.em < 60_000) return cache.dados;
  const d = montarDados(db);
  for (const o of d.ofertas) {
    const r = linhaDe.get(o.id);
    if (o.loja === 'amazon' && r) { // montarDados tira preço e foto da Amazon (regra do site do Pages); aqui voltam
      Object.assign(o, { preco: r.preco_cent > 0 ? r.preco_cent : null, de: r.preco_original_cent > r.preco_cent ? r.preco_original_cent : null,
        pix: r.preco_pix_cent > 0 && r.preco_pix_cent < r.preco_cent ? r.preco_pix_cent : null,
        img: /^https:\/\/[^\s"'<>()]+$/.test(r.imagem ?? '') ? r.imagem : null,
        conferido: [iso(r.coletado), iso(r.editado_em)].filter(Boolean).sort().at(-1) ?? null, condicoesLoja: [] });
    }
    o.serie = historicoDe.all(r?.chave ?? '');
    o.seloHist = situacao(o).precoAtual ? seloHistorico(o.preco, o.serie) : null;
  }
  d.porId = new Map(d.ofertas.map((o) => [o.id, o]));
  cache = { em: Date.now(), dados: d };
  return d;
}

const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const diaCurto = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const LINK_LOJA = 'rel="nofollow sponsored noopener"';
const abaixoDoNormal = (o) => o.seloHist?.tipo === 'menor' || o.seloHist?.tipo === 'bom';

// Ícones de traço simples, desenhados aqui (sem biblioteca).
const ICONES = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  selo: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  desconto: '<path d="M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
  cupons: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4zM10 6v12" />',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  busca: '<path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
};
const icone = (n) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;

// Menu: o mesmo na barra lateral (computador) e na página /menu (celular).
function menu(atual) {
  const item = (chave, href, texto, ic) => `<a href="${href}"${chave === atual ? ' aria-current="page"' : ''}>${ic ? icone(ic) : ''}<span>${h(texto)}</span></a>`;
  return `<nav class="nav" aria-label="Menu">${item('inicio', '/', 'Início', 'inicio')}${item('selo', '/?ordem=selo', 'Abaixo do normal', 'selo')}${item('desconto', '/?ordem=desconto', 'Maior desconto', 'desconto')}${item('cupons', '/cupons', 'Cupons', 'cupons')}${item('gerar', '/gerar', 'Gerar link', 'link')}
${['Especiais', 'Mais buscados'].map((g) => `<p class="secao">${g}</p>${Object.entries(ESPECIAIS).filter(([, e]) => e.grupo === g).map(([k, e]) => item(`especial:${k}`, `/?especial=${k}`, e.titulo)).join('')}`).join('')}
<p class="secao">Categorias</p>${Object.entries(CATEGORIAS).map(([k, t]) => item(`categoria:${k}`, `/?categoria=${k}`, t)).join('')}
<p class="secao">Preço</p>${Object.entries(FAIXAS).map(([k, [t]]) => item(`faixa:${k}`, `/?faixa=${k}`, t)).join('')}</nav>`;
}

const busca = (id, q = '') => `<form class="busca" role="search" action="/"><label class="vh" for="${id}">Buscar ofertas</label>${icone('busca')}<input id="${id}" name="q" type="search" value="${h(q)}" placeholder="Buscar ofertas"></form>`;

function lateralDireita() {
  const d = dados();
  const destaques = d.ofertas.filter(abaixoDoNormal).slice(0, 6);
  return `<aside class="direita" aria-label="Destaques">${busca('busca-direita')}
${destaques.length ? `<section><h2>Abaixo do normal agora</h2>${destaques.map((o) => `<a class="mini" href="/p/${o.id}">${o.img ? `<img src="${h(o.img)}" alt="" loading="lazy">` : '<span class="mini-vazio"></span>'}<span><span class="mini-nome">${h(o.nome)}</span><span class="mini-preco"><strong>${reais(o.preco)}</strong> · ${h(LOJAS[o.loja] ?? o.loja)}</span></span></a>`).join('')}<a class="ver-tudo" href="/?ordem=selo">Ver todas</a></section>` : ''}
<section><h2>Cupons</h2><p><a href="/cupons">${d.cupons.length} ${d.cupons.length === 1 ? 'cupom válido' : 'cupons válidos'} agora</a></p></section></aside>`;
}

function pagina(titulo, corpo, { atual = '', q = '' } = {}) {
  const aba = (chave, href, texto, ic) => `<a href="${href}"${chave === atual ? ' aria-current="page"' : ''}>${icone(ic)}<span>${texto}</span></a>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(titulo)} · A Diretoria</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#101B2D">
<link rel="icon" href="/img/avatar-check.png"><link rel="stylesheet" href="/site.css?v=2"></head><body><div class="app">
<aside class="lateral"><a class="marca" href="/"><img src="/img/wordmark-azul.png" alt="A Diretoria" width="1256" height="264"></a>${menu(atual)}<span class="teste">Versão de teste</span></aside>
<div class="centro"><header class="topo-cel"><a class="marca" href="/"><img src="/img/wordmark-azul.png" alt="A Diretoria" width="1256" height="264"></a>${busca('busca-topo', q)}</header>
<main>${corpo}</main>
<footer class="rodape"><p>Links de afiliado: A Diretoria pode receber comissão pelas compras, sem custo extra para você. Preços e condições podem mudar na loja a qualquer momento.</p><p>Versão de teste.</p></footer></div>
${lateralDireita()}</div>
<nav class="abas" aria-label="Atalhos">${aba('inicio', '/', 'Início', 'inicio')}${aba('selo', '/?ordem=selo', 'Abaixo', 'selo')}${aba('cupons', '/cupons', 'Cupons', 'cupons')}${aba('menu', '/menu', 'Menu', 'menu')}</nav></body></html>`;
}

function blocoPreco(o) {
  const p = precoComCondicoes(o);
  if (!p) return '<p class="rotulo-preco">Confira o preço na loja</p>';
  const atual = situacao(o).precoAtual;
  const d = desconto(o);
  return `<p class="preco${atual ? '' : ' antigo'}"><strong>${reais(p.principal.valor)}</strong>${o.de ? ` <s>${reais(o.de)}</s>` : ''}${d ? ` <span class="off">-${d}%</span>` : ''}</p>
${p.principal.rotulo !== 'na loja' ? `<p class="rotulo-preco">${h(p.principal.rotulo)}</p>` : ''}${atual ? '' : `<p class="rotulo-preco">Preço visto ${h(haQuanto(o.conferido))}: confira na loja</p>`}`;
}

const selo = (s) => (s ? `<span class="selo selo-${s.tipo}">${h(s.texto)}</span>` : '');

// Oferta em linha: foto à esquerda, dados e botão à direita.
function item(o) {
  const nomeLoja = LOJAS[o.loja] ?? o.loja;
  const d = desconto(o);
  return `<article class="item"><a class="item-foto" href="/p/${o.id}" tabindex="-1" aria-hidden="true">${o.img ? `<img src="${h(o.img)}" alt="" loading="lazy">` : `<span>${h(nomeLoja)}</span>`}${d ? `<span class="item-off">-${d}%</span>` : ''}</a>
<div class="item-corpo"><p class="item-meta">${h(nomeLoja)} · ${h(haQuanto(o.em))}</p><h2><a href="/p/${o.id}">${h(o.nome)}</a></h2>${blocoPreco(o)}
<div class="item-pe">${selo(o.seloHist)}<a class="botao-loja" href="${h(o.link)}" ${LINK_LOJA}>Ir para a loja <span aria-hidden="true">↗</span></a></div></div></article>`;
}

function paginaOfertas(q) {
  const d = dados();
  const estado = { anteriores: true, q: q.get('q')?.slice(0, 80) ?? '', loja: q.get('loja') ?? '', categoria: q.get('categoria') ?? '', faixa: q.get('faixa') ?? '', ordem: q.get('ordem') ?? '' };
  const especial = ESPECIAIS[q.get('especial')] ? q.get('especial') : '';
  let lista = filtrarOfertas(especial ? d.ofertas.filter((o) => doEspecial(especial, o.nome)) : d.ofertas, estado);
  if (estado.ordem === 'selo') lista = lista.filter(abaixoDoNormal);
  const total = lista.length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const pg = Math.min(paginas, Math.max(1, Math.floor(Number(q.get('pagina'))) || 1));
  const com = (mudar) => { const p = new URLSearchParams(q); p.delete('pagina'); for (const [k, v] of Object.entries(mudar)) v ? p.set(k, v) : p.delete(k); return `?${h(p)}`; };
  const titulo = estado.q ? `Busca: ${estado.q}` : especial ? ESPECIAIS[especial].titulo : estado.loja && LOJAS[estado.loja] ? `Ofertas ${LOJAS[estado.loja]}`
    : estado.categoria && CATEGORIAS[estado.categoria] ? CATEGORIAS[estado.categoria] : estado.faixa && FAIXAS[estado.faixa] ? `Ofertas ${FAIXAS[estado.faixa][0].toLowerCase()}`
    : estado.ordem === 'selo' ? 'Abaixo do normal' : 'Ofertas aprovadas';
  const atual = estado.q ? '' : especial ? `especial:${especial}` : estado.loja ? `loja:${estado.loja}` : estado.categoria ? `categoria:${estado.categoria}` : estado.faixa ? `faixa:${estado.faixa}` : estado.ordem === 'selo' ? 'selo' : estado.ordem === 'desconto' ? 'desconto' : 'inicio';
  const ordens = { '': 'Recentes', desconto: 'Maior desconto', menor: 'Menor preço', selo: 'Abaixo do normal' };
  const chips = Object.entries(ordens).map(([k, t]) => `<a href="${com({ ordem: k })}"${estado.ordem === k ? ' aria-current="true"' : ''}>${t}</a>`).join('');
  const pag = (n, t) => `<a href="${com({ pagina: String(n) })}">${t}</a>`;
  return pagina(titulo, `<section class="cabeca"><h1>${h(titulo)}</h1>
<p>${total} ${total === 1 ? 'oferta' : 'ofertas'} dos últimos 90 dias, com selo de preço pelo histórico de cada produto.</p><nav class="chips" aria-label="Ordem">${chips}</nav></section>
<div class="feed">${lista.slice((pg - 1) * POR_PAGINA, pg * POR_PAGINA).map(item).join('') || '<p class="vazio">Nenhuma oferta com esses filtros.</p>'}</div>
${paginas > 1 ? `<nav class="paginas" aria-label="Páginas">${pg > 1 ? pag(pg - 1, 'Anterior') : ''}<span>Página ${pg} de ${paginas}</span>${pg < paginas ? pag(pg + 1, 'Próxima') : ''}</nav>` : ''}`, { atual, q: estado.q });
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
  const p = precoComCondicoes(o);
  const serie = o.serie ?? [];
  const valores = serie.map((s) => s.preco);
  const historico = serie.length >= 2
    ? `${grafico(serie)}<p class="resumo-hist">Menor: <strong>${reais(Math.min(...valores))}</strong> · Mediana: <strong>${reais(mediana(valores))}</strong> · Maior: <strong>${reais(Math.max(...valores))}</strong> · ${serie.length} dias com preço registrado</p>`
    : '<p>Ainda não há histórico suficiente para este produto. O robô registra um preço por dia.</p>';
  return pagina(o.nome, `<p class="voltar"><a href="/">← Ofertas</a></p><article class="produto">
${o.img ? `<img class="produto-foto" src="${h(o.img)}" alt="">` : ''}<div class="produto-info"><p class="item-meta">${h(nomeLoja)}</p><h1>${h(o.nome)}</h1>
${blocoPreco(o)}${selo(o.seloHist)}<p class="quando">${h(quandoTexto(o))}</p>
${p?.alternativas.length ? `<ul class="alternativas">${p.alternativas.map((a) => `<li>${reais(a.valor)} ${h(a.rotulo)}</li>`).join('')}</ul>` : ''}
${p?.condicoes.length ? `<ul class="condicoes">${p.condicoes.map((c) => `<li>${h(c)}</li>`).join('')}</ul>` : ''}
<a class="botao" href="${h(o.link)}" ${LINK_LOJA}>Ir para a loja <span aria-hidden="true">↗</span></a></div></article>
<section class="historico"><h2>Histórico de preço (90 dias)</h2>${historico}</section>`);
}

function paginaCupons() {
  const { cupons } = dados();
  const itens = cupons.map((c) => `<article class="item item-cupom"><div class="item-corpo"><p class="item-meta">${h(LOJAS[c.loja] ?? c.loja)}</p><h2>${h(c.titulo)}</h2>
${c.detalhe ? `<p class="rotulo-preco">${h(c.detalhe)}</p>` : ''}<p class="rotulo-preco">${[c.minimo ? `Compra mínima de ${reais(c.minimo)}` : '', c.teto ? `desconto máximo de ${reais(c.teto)}` : '', c.validade ? `válido até ${h(String(c.validade).slice(0, 10).split('-').reverse().join('/'))}` : ''].filter(Boolean).join(' · ')}</p>
<div class="item-pe"><a class="botao-loja" href="${h(c.link)}" ${LINK_LOJA}>Pegar cupom <span aria-hidden="true">↗</span></a></div></div></article>`).join('');
  return pagina('Cupons', `<section class="cabeca"><h1>Cupons</h1><p>Cupons publicados nos grupos e ainda válidos. Confira as regras na loja antes de comprar.</p></section>
<div class="feed">${itens || '<p class="vazio">Nenhum cupom válido agora.</p>'}</div>`, { atual: 'cupons' });
}

// Gerar link: a pessoa cola o link de um produto que achou sozinha e recebe o link de afiliado da Diretoria.
// Quem converte é o robô (mesma VPS), com limite de 5 links por hora por pessoa; o site só mostra o resultado.
const ROBO = process.env.ROBO_URL ?? 'http://127.0.0.1:3000';
function paginaGerar({ link = '', erro = '', r = null } = {}) {
  const saida = r ? `<section class="gerado" aria-live="polite"><h2>Seu link ${h(LOJAS[r.loja] ?? '')}</h2>
<label for="gerado">Selecione e copie o link</label><input id="gerado" type="text" readonly value="${h(r.link)}">
<p><a class="botao-loja" href="${h(r.link)}" ${LINK_LOJA}>Abrir na loja <span aria-hidden="true">↗</span></a></p>
<p class="rotulo-preco">Preço, estoque e condições são os da loja na hora da compra.</p></section>` : '';
  return pagina('Gerar link', `<section class="cabeca"><h1>Gerar link</h1><p>Achou um produto por conta própria? Cole o link aqui e compre pelo link da Diretoria. Vale para Mercado Livre, Amazon, Shopee, Magalu, Nike e KaBuM.</p></section>
<form class="gerar" method="post" action="/gerar"><label for="link">Link do produto</label><input id="link" name="link" type="url" required maxlength="2000" placeholder="https://" value="${h(link)}">
${erro ? `<p class="erro" role="alert">${h(erro)}</p>` : ''}<button type="submit">Gerar link</button></form>${saida}`, { atual: 'gerar' });
}

async function gerarLink(req, enviar) {
  const origem = req.headers.origin;
  if (origem && URL.parse(origem)?.host !== req.headers.host) return enviar(403, 'Origem recusada', 'text/plain; charset=utf-8');
  let corpo = '';
  for await (const c of req) if ((corpo += c).length > 4096) return enviar(413, 'Link grande demais', 'text/plain; charset=utf-8');
  const link = String(new URLSearchParams(corpo).get('link') ?? '').trim();
  if (!process.env.GERADOR_TOKEN) return enviar(503, paginaGerar({ link, erro: 'O gerador de links está desligado agora.' }));
  try {
    const resp = await fetch(`${ROBO}/interno/gerar-link`, {
      method: 'POST', body: new URLSearchParams({ link }), signal: AbortSignal.timeout(90_000),
      headers: { 'x-interno': process.env.GERADOR_TOKEN, 'x-cliente': String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress) },
    });
    const r = await resp.json();
    const seguro = resp.ok && linkLoja(r.link, r.loja);
    return seguro ? enviar(200, paginaGerar({ r: { loja: r.loja, link: seguro } }))
      : enviar(resp.ok ? 502 : resp.status, paginaGerar({ link, erro: r.erro ?? 'Não deu para gerar o link agora.' }));
  } catch (e) {
    console.error(new Date().toISOString(), 'gerar link', e.message);
    return enviar(503, paginaGerar({ link, erro: 'O gerador não respondeu. Tente de novo em instantes.' }));
  }
}

const paginaMenu = () => pagina('Menu', `<section class="cabeca"><h1>Menu</h1></section>${menu('')}`, { atual: 'menu' });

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
  const url = new URL(req.url, 'http://local');
  if (req.method === 'POST' && url.pathname === '/gerar') return gerarLink(req, enviar);
  if (!['GET', 'HEAD'].includes(req.method)) return enviar(405, 'Método não permitido', 'text/plain; charset=utf-8');
  try {
    if (url.pathname === '/robots.txt') return enviar(200, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8');
    if (ESTATICOS[url.pathname]) {
      const arq = ESTATICOS[url.pathname];
      return enviar(200, readFileSync(resolve(RAIZ, arq)), TIPOS[extname(arq)], { 'cache-control': 'public, max-age=3600' });
    }
    if (url.pathname === '/') return enviar(200, paginaOfertas(url.searchParams));
    if (url.pathname === '/cupons') return enviar(200, paginaCupons());
    if (url.pathname === '/menu') return enviar(200, paginaMenu());
    if (url.pathname === '/gerar') return enviar(200, paginaGerar());
    const id = url.pathname.match(/^\/p\/(\d{1,9})$/)?.[1];
    const o = id && dados().porId.get(Number(id));
    if (o) return enviar(200, paginaProduto(o));
    return enviar(404, pagina('Não encontrado', '<section class="cabeca"><h1>Página não encontrada</h1><p>A oferta pode ter saído da lista. <a href="/">Ver as ofertas</a></p></section>'));
  } catch (e) {
    console.error(new Date().toISOString(), req.url, e);
    return enviar(500, 'Erro ao montar a página. Tente de novo em instantes.', 'text/plain; charset=utf-8');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.env.PORTA ?? 8790);
  createServer(atender).listen(porta, '127.0.0.1', () => console.log(`site novo em http://127.0.0.1:${porta}`));
}
