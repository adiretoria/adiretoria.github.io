import test from 'node:test';
import assert from 'node:assert/strict';
import { mediana, seloHistorico } from '../servidor/historico.js';

const serie = (precos, inicio = '2026-11-01') =>
  precos.map((preco, i) => ({ dia: new Date(Date.parse(inicio) + i * 86_400_000).toISOString().slice(0, 10), preco }));

test('mediana', () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 2, 3]), 3); // (2+3)/2 arredondado
  assert.equal(mediana([]), null);
});

test('selos pelo histórico', () => {
  const s = serie([100, 100, 100, 100, 100, 100, 100, 90]);
  assert.equal(seloHistorico(90, s, '2026-11-08').tipo, 'menor');
  assert.equal(seloHistorico(90, s, '2026-11-08').texto, 'Menor preço em 8 dias');
  assert.equal(seloHistorico(95, serie([100, 100, 100, 100, 100, 100, 100, 90])).tipo, 'bom');
  assert.equal(seloHistorico(110, s).tipo, 'inflado');
  assert.equal(seloHistorico(100, s), null); // na mediana: sem selo
  assert.equal(seloHistorico(100, serie(Array(30).fill(100))), null); // preço parado: não é "menor preço"
  assert.equal(seloHistorico(50, serie([100, 100, 100])), null); // pouco histórico
  assert.equal(seloHistorico(0, s), null);
  assert.equal(seloHistorico(80, serie(Array(200).fill(100), '2026-01-01'), '2026-12-10').texto, 'Menor preço em 90 dias');
});
