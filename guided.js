'use strict';

window.DyshiGuided = (() => {
  const free = (seconds, voice) => ['rest',seconds,0,'Дышите свободно',voice];
  const even = (seconds, spoken) => [
    ['in',seconds,1,'Вдох',spoken && 'in'],
    ['out',seconds,0,'Выдох',spoken && 'out']
  ];
  const box = seconds => [
    ['in',seconds,1,'Вдох'], ['hold',seconds,1,'Пауза после вдоха'],
    ['out',seconds,0,'Выдох'], ['hold',seconds,0,'Пауза после выдоха']
  ];
  const nadi = [
    ['in',5,1,'Вдох левой ноздрёй'], ['out',5,0,'Выдох правой ноздрёй'],
    ['in',5,1,'Вдох правой ноздрёй'], ['out',5,0,'Выдох левой ноздрёй']
  ];
  const config = {
    coherent: {title:'Когерентное дыхание', tip:'Дышите спокойно и неглубоко, без усилия и задержек.', rhythms:[4,5,6,7], rhythm:5, minutes:[3,5,10], length:5},
    box: {title:'Таймер коробочного дыхания', tip:'Паузы по желанию. Если хочется вдохнуть, пропустите паузу или дышите свободно.', rhythms:[3,4], rhythm:4, cycles:[4,10,15,20], length:4},
    alternate: {title:'Нади Шодхана', tip:'Мягко закрывайте пальцем соседнюю ноздрю. Меняйте сторону без задержки. При заложенности дышите свободно.', cycles:[9,12,15], length:9},
    meditation: {title:'Дыхание с медитацией', tip:'Мягкий сценарий с короткими подсказками. Во время свободных блоков дышите в своём ритме.', source:'https://www.youtube.com/watch?v=ivQFSE5kFA4'},
    reset: {title:'Быстрая перезагрузка', tip:'Мягкий сценарий без задержек. Дышите без усилия, замедлитесь или остановитесь при дискомфорте.', source:'https://rutube.ru/video/99680801b88f9e0177372c4acab6778b/'}
  };
  const information = {
    cellular: ['Клеточное дыхание','Название серии интенсивных упражнений. Доступные материалы не дают точного ритма всех фаз. Практика с быстрым дыханием и задержками в приложении не запускается.','https://www.youtube.com/watch?v=Vi6DavnhqP4'],
    dmt: ['ДМТ-дыхание','Интенсивное дыхание с задержкой. Приложение не даёт инструкций для самостоятельной сессии и не утверждает, что упражнение повышает выработку ДМТ.','https://www.youtube.com/watch?v=aZXOu3papXw'],
    fire: ['Дыхание огня','Общее название нескольких ритмичных техник. В материалах нет подтверждённого темпа, поэтому автоматической практики здесь нет.','https://www.youtube.com/watch?v=zfiQf0bEBNM'],
    alkaline: ['Щелочное дыхание','В материалах описан выдох через слегка сомкнутые губы. Мягкий вариант уже есть в каталоге. Название не подразумевает доказанного изменения pH.','https://www.youtube.com/watch?v=zfiQf0bEBNM']
  };
  const repeat = (cycle,count) => Array.from({length:count},() => cycle).flat();
  const programs = {
    meditation: [free(30,'settle'),...repeat(even(4),15),free(60,'attention'),...repeat(even(5),12),free(60,'comfort'),...repeat(even(4),15),free(120,'release')],
    reset: [free(30,'gentle'),...repeat(even(3,true),20),free(30,'free'),...repeat(even(4,true),22),free(4),free(120,'release')]
  };
  function phases(name,rhythm=config[name].rhythm,length=config[name].length) {
    const mode = config[name];
    if (programs[name]) return programs[name];
    if ((mode.rhythms && !mode.rhythms.includes(rhythm)) || !(mode.minutes || mode.cycles).includes(length)) return;
    const cycle = name === 'coherent' ? even(rhythm) : name === 'box' ? box(rhythm) : nadi;
    const count = mode.minutes ? Math.floor(length * 60 / (2 * rhythm)) : length;
    return [free(15),...repeat(cycle,count),free(15)];
  }
  return {config,information,phases};
})();

window.DyshiCueRanges = {"settle":[0,89245],"attention":[89245,82706],"comfort":[171951,77437],"release":[249388,99170],"gentle":[348558,64675],"free":[413233,33532],"in":[446765,18765],"out":[465530,19564]};
