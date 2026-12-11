// Seções do menu do site de teste montadas pelo nome do produto (função pura, testada em test/especiais.test.js).
import { semAcento, categoriaDoNome } from '../regras.js';

const texto = (nome) => ` ${semAcento(nome).replace(/[^a-z0-9 -]/g, ' ')} `;

// Café: só café, máquinas e acessórios de barista. "Café" em perfume, sabonete, vela ou roupa (cor café) fica de fora.
const CAFE = /\b(cafes?|cafeteiras?|espresso|expresso|nespresso|dolce gusto|tres coracoes|moedor|moinho|barista|pitcher|tamper|porta ?filtro|prensa francesa|coador|v60|aeropress|chemex|moka|chaleira bico de ganso|espumador|vaporizador de leite)\b/;
const NAO_CAFE = /\b(desodorante|perfume|colonia|body splash|sabonete|shampoo|condicionador|hidratante|creme|esfoliante|locao|oleo|vela|aromatizador|difusor|essencia|mesa|esmalte|cafe (da )?manha)\b/;

export const ESPECIAIS = {
  natal: {
    grupo: 'Especiais', titulo: 'Especial de Natal',
    teste: (n) => /\b(natal|natalin[oa]s?|papai noel|pisca[- ]pisca|panett?ones?|chocott?ones?|guirlandas?|presepios?|festao|amigo secreto)\b/.test(n),
  },
  cafe: {
    grupo: 'Especiais', titulo: 'Café e acessórios',
    teste: (n, nome) => CAFE.test(n) && !NAO_CAFE.test(n) && !['beleza', 'moda'].includes(categoriaDoNome(nome)),
  },
  'smart-tv': {
    grupo: 'Mais buscados', titulo: 'Smart TVs',
    teste: (n) => /\b(smart ?tv|televisao|televisor|tv (led|qled|oled|uhd|4k|\d{2}))\b/.test(n) && !/\b(suporte|controle|antena|cabo|capa|box|stick|conversor|rack|painel)\b/.test(n),
  },
  'ar-condicionado': {
    grupo: 'Mais buscados', titulo: 'Ar-condicionado',
    teste: (n) => /\b(ar[- ]condicionado|\d{4,5} ?btus?)\b/.test(n) && !/\b(suporte|controle|capa|higienizador|limpa|spray|filtro|tubulacao|cano)\b/.test(n),
  },
};

export const doEspecial = (chave, nome) => !!ESPECIAIS[chave]?.teste(texto(nome), nome);
