// One local route and one display name per game. Hints are for search and screen readers.
const games=[
  ['focus','В яблочко','Найди центр фигуры','eye'],
  ['space','Ровный шаг','Выровняй отступы между блоками','eye'],
  ['tint','Лишний оттенок','Заметь разницу в цвете','eye'],
  ['bezier','Кривая Безье','Обведи контур кривой','vector'],
  ['kern','Кернинг','Выровняй интервалы между буквами','vector'],
  ['shape','Контур','Управляй вершинами фигуры','vector'],
  ['boolean','Фигуры','Составь фигуру с помощью логических операций','vector'],
  ['unsee','Детектив','Сравни макеты интерфейса','color'],
  ['triangle','Абзац','Настрой типографику текста','vector'],
  ['centred','По центру?','Проверь выравнивание','color'],
  ['color','Палитра','Подбери цвет по образцу','color'],
  ['colorfle','Замес','Подбери пропорции красок','color'],
  ['kolor','Фотовспышка','Запомни оттенок','color'],
  ['flex','Книжная полка','Расставь книги с помощью Flexbox','layout'],
  ['grid','Мозаика','Повтори узор по клеткам','layout'],
  ['select','Селектор','Выдели элементы по правилу','code'],
  ['css','Угадай CSS','Подбери стиль к изображению','code'],
  ['stack','Слои','Восстанови порядок наложения кругов','layout']
];
export const designGames=games.map(([key,title,description,engine])=>{
  const id='practice-'+key;
  return {id,title,description,engine,group:'design-games',kind:'game',
    href:'/artemkuzin.ru/cases-desktop#file='+id,icon:'/artemkuzin.ru/assets/desktop/icons/practice/'+key+'.webp'};
});
