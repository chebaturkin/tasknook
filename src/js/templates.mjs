const templates = new Map([
  ['week-v1', {
    title: 'Начало недели',
    description: 'Разобрать накопившееся и выбрать главное.',
    tasks: [
      { title: 'Собрать открытые дела в один список', day: 0 },
      { title: 'Выбрать три главных дела недели', day: 0 },
      { title: 'Оставить в календаре время на главное', day: 1 },
    ],
  }],
  ['trip-v1', {
    title: 'Перед поездкой',
    description: 'Билеты, дорога и то, что легко забыть.',
    tasks: [
      { title: 'Сохранить билеты и адрес ночлега' },
      { title: 'Проверить время выезда и дорогу' },
      { title: 'Собрать документы, лекарства и зарядку' },
    ],
  }],
]);

export const TEMPLATE_IDS = Object.freeze([...templates.keys()]);

export function getTemplate(id) {
  return templates.get(id);
}

export function readTemplateId(location) {
  const query = new URL(location).searchParams;
  const webIds = query.getAll('plan');
  const telegramIds = query.getAll('tgWebAppStartParam');
  if (webIds.length > 1 || telegramIds.length > 1) return null;
  if (webIds.length && telegramIds.length && webIds[0] !== telegramIds[0]) return null;
  const id = webIds[0] ?? telegramIds[0];
  return templates.has(id) ? id : null;
}

export function templateLink(id, location, useTelegram = false) {
  if (!templates.has(id)) return null;
  const { pathname, origin } = new URL(location);
  if (useTelegram && origin === 'https://chebaturkin.github.io' && (pathname === '/tasknook/' || pathname === '/tasknook/index.html')) {
    return 'https://t.me/TaskNookBot?startapp=' + id;
  }
  const link = new URL(pathname, origin);
  link.searchParams.set('plan', id);
  return link.href;
}
