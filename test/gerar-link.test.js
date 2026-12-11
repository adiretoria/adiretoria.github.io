import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Banco vazio com as tabelas que o servidor lê, e um robô falso no lugar do /interno/gerar-link.
const arq = join(mkdtempSync(join(tmpdir(), 'site-gerar-')), 'radar.db');
new DatabaseSync(arq).exec(`create table ofertas (id integer primary key, chave text, loja text, nome text, preco_cent integer, preco_original_cent integer,
  preco_pix_cent integer, imagem text, url text, afiliado text, selo text, cupom_loja text, enviado_em text, revisao text, coletado text, editado_em text,
  categoria text, fonte text, dados_comerciais text);
  create table precos (chave text, dia text, preco_cent integer);
  create table cupons_lojas (id integer primary key, loja text, campanha text, titulo text, subtitulo text, tipo text, valor real,
    minimo_cent integer, teto_cent integer, validade text, enviado_em text);
  create table envios (id integer primary key, texto text, origem text, cupom_id integer);`);

let resposta = { status: 200, corpo: { loja: 'magalu', link: 'https://www.magazinevoce.com.br/diretoria/p/123/' } };
const pedidos = [];
const robo = createServer(async (req, res) => {
  let corpo = '';
  for await (const c of req) corpo += c;
  pedidos.push({ segredo: req.headers['x-interno'], cliente: req.headers['x-cliente'], link: new URLSearchParams(corpo).get('link') });
  res.writeHead(resposta.status, { 'content-type': 'application/json' }).end(JSON.stringify(resposta.corpo));
});
await new Promise((r) => robo.listen(0, '127.0.0.1', r));
Object.assign(process.env, { RADAR_DB: arq, ROBO_URL: `http://127.0.0.1:${robo.address().port}`, GERADOR_TOKEN: 'segredo-teste' });
const { atender } = await import('../servidor/servidor.js');
const site = createServer(atender);
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${site.address().port}`;
const gerar = (link, headers = {}) => fetch(`${base}/gerar`, { method: 'POST', body: new URLSearchParams({ link }), headers: { 'cf-connecting-ip': '200.9.9.9', ...headers } });

test.after(() => { site.close(); robo.close(); });

test('gerar link: página, conversão pelo robô com segredo e IP, link mostrado', async () => {
  assert.match(await (await fetch(`${base}/gerar`)).text(), /<form class="gerar" method="post" action="\/gerar">/);
  const r = await gerar('https://www.magazineluiza.com.br/x/p/123/');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /value="https:\/\/www\.magazinevoce\.com\.br\/diretoria\/p\/123\/"/);
  assert.deepEqual(pedidos.at(-1), { segredo: 'segredo-teste', cliente: '200.9.9.9', link: 'https://www.magazineluiza.com.br/x/p/123/' });
});

test('gerar link: erro do robô aparece; link fora da loja nunca vira botão; outra origem é recusada', async () => {
  resposta = { status: 429, corpo: { erro: 'Limite de 5 links por hora. Tente de novo mais tarde.' } };
  const limite = await gerar('https://www.magazineluiza.com.br/x/p/123/');
  assert.equal(limite.status, 429);
  assert.match(await limite.text(), /Limite de 5 links por hora/);
  resposta = { status: 200, corpo: { loja: 'magalu', link: 'https://evil.test/p/1' } };
  const estranho = await gerar('https://www.magazineluiza.com.br/x/p/123/');
  assert.equal(estranho.status, 502);
  assert.doesNotMatch(await estranho.text(), /evil\.test/);
  assert.equal((await gerar('https://www.magazineluiza.com.br/x/p/123/', { origin: 'https://evil.test' })).status, 403);
});
