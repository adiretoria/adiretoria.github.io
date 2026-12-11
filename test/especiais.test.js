import test from 'node:test';
import assert from 'node:assert/strict';
import { doEspecial } from '../servidor/especiais.js';

const casa = (chave, sim, nao) => {
  for (const n of sim) assert.equal(doEspecial(chave, n), true, `${chave} devia aceitar: ${n}`);
  for (const n of nao) assert.equal(doEspecial(chave, n), false, `${chave} devia recusar: ${n}`);
};

test('Especial de Natal', () => casa('natal',
  ['Árvore de Natal 1,80m 580 galhos', 'Pisca-Pisca 100 LEDs', 'Panettone Bauducco', 'Kit Enfeites Natalinos'],
  ['Smart TV 50" 4K', 'Panela de pressão']));

test('Café e acessórios: café, máquinas e barista, nunca perfume, sabonete ou roupa', () => casa('cafe',
  ['Cafeteira Expresso Oster', 'Café em Grãos Três Corações 1kg', 'Cápsulas Nespresso Original', 'Moedor de Café Elétrico',
    'Pitcher Inox 600ml Barista', 'Tamper 51mm', 'Prensa Francesa 600ml'],
  ['Desodorante Antitranspirante Café', 'Perfume Coffee Café Masculino', 'Sabonete Esfoliante de Café', 'Vela Aromática Café',
    'Sandália Rasteira Cor Café', 'Bandeja Café Manhã Na Cama', 'Kit Café da Manhã', 'Mesa de Café Industrial', 'Shampoo Cafeína']));

test('Smart TVs sem acessórios', () => casa('smart-tv',
  ['Smart TV 50" Samsung Crystal UHD 4K', 'Smart Tv 43 Polegadas LG', 'Televisão TCL 55'],
  ['Suporte para TV de Parede', 'Controle Remoto Smart TV', 'Fire TV Stick', 'TV Box Android']));

test('Ar-condicionado sem acessórios', () => casa('ar-condicionado',
  ['Ar-Condicionado Split Inverter 12000 BTUs', 'Ar Condicionado Portátil 9000 Btus'],
  ['Suporte para Ar Condicionado', 'Higienizador Spray Ar-Condicionado', 'Controle Universal Ar Condicionado']));
