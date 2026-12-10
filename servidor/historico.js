// Selo pelo histórico de preço (tabela `precos` do robô: um preço por produto por dia).
// Funções puras, testadas em test/historico.test.js. Nada é inventado: pouco histórico = sem selo.

export const MIN_DIAS = 7; // menos dias que isso não sustenta comparação nenhuma

export function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

// serie: [{ dia: 'AAAA-MM-DD', preco: centavos }] em ordem de data. preco: preço atual em centavos.
// Devolve { tipo, texto } ou null. Quem chama só usa o selo se o preço atual foi conferido há pouco.
export function seloHistorico(preco, serie, hoje = new Date().toISOString().slice(0, 10)) {
  if (!(preco > 0) || !serie || serie.length < MIN_DIAS) return null;
  const valores = serie.map((p) => p.preco);
  const menor = Math.min(...valores);
  const med = mediana(valores);
  const dias = Math.min(90, Math.round((Date.parse(hoje) - Date.parse(serie[0].dia)) / 86_400_000) + 1);
  // Preço que nunca mudou não é "menor preço": precisa estar abaixo da mediana também.
  if (preco <= menor && preco < med) return { tipo: 'menor', texto: `Menor preço em ${dias} dias` };
  // Conta só com inteiros (centavos): 5% abaixo / 10% acima da mediana, sem erro de ponto flutuante.
  if (preco * 20 <= med * 19) return { tipo: 'bom', texto: 'Bom preço' };
  if (preco * 10 >= med * 11) return { tipo: 'inflado', texto: 'Preço acima do normal' };
  return null;
}
