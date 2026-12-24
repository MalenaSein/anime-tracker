import { parseList } from './importParser';

test('parsea TSV con estrellas y con rating numérico', () => {
  const result = parseList(
    '134\tmob psycho\tShonen\tAbandonado\t⭐⭐⭐\t17\n' +
    '135\tErased\tSeinen\tVisto\t4\t12'
  );

  expect(result).toEqual([
    {
      nombre: 'mob psycho',
      tipo: 'Shonen',
      estado: 'Abandonado',
      calificacion: 3,
      capitulos_vistos: 17
    },
    {
      nombre: 'Erased',
      tipo: 'Seinen',
      estado: 'Visto',
      calificacion: 4,
      capitulos_vistos: 12
    }
  ]);
});

test('parsea rating vacío como null y rechaza inválidos', () => {
  const result = parseList('mob psycho\tShonen\tAbandonado\t\t17');
  expect(result[0].calificacion).toBeNull();

  expect(() => parseList('mob psycho\tShonen\tAbandonado\t9\t17')).toThrow(/calificación/i);
  expect(() => parseList('mob psycho\tShonen')).toThrow(/Línea 1/);
});

test('parsea JSON array y objeto con animes', () => {
  expect(parseList('[{"nombre":"Erased"}]')).toEqual([{ nombre: 'Erased' }]);
  expect(parseList('{"animes":[{"nombre":"Erased"}]}')).toEqual([{ nombre: 'Erased' }]);
  expect(() => parseList('{"animes":[]}')).toThrow(/animes/);
});
