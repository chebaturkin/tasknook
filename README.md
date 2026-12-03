# Твой Задачник

Список дел с календарём, коротким обучением и Рыжиком. Задачи сохраняются после перезагрузки. Приложение открывается в браузере и в Telegram.

[Демо с примерами](https://chebaturkin.github.io/todo-list/?example=1) · [Telegram Mini App](https://t.me/TaskNookBot?startapp) · [Кейс в PDF](docs/case-study.pdf)

![Твой Задачник на десктопе. Календарь, поле ввода и задачи по датам](docs/screenshots/desktop.png)

| Мобильный список | Редактор | Первый урок |
| --- | --- | --- |
| ![Список на мобильном](docs/screenshots/mobile.png) | ![Планирование в редакторе задачи](docs/screenshots/editor.png) | ![Рыжик показывает, где запланировать задачу](docs/screenshots/guide.png) |

[Меню действий](docs/screenshots/menu.png) · [Календарь выбора даты](docs/screenshots/picker.png)

## Как устроен интерфейс

- Для новой задачи хватит названия. Дату, время, длительность и иконку можно добавить при создании или в редакторе. Дата и время открываются в собственных русскоязычных окнах.
- Нажатие на название или галочку меняет статус. Значок справа открывает меню с отметкой, деталями и удалением. Удержание строки открывает то же меню. Удаление можно отменить.
- Выбранный день вырастает и встаёт в центр календаря. Общий список сгруппирован по датам, поиск и дополнительные фильтры находятся у заголовка.
- Рыжик ведёт от планирования и календаря к отметке и меню учебной задачи. Кнопка в каждой реплике называет действие, которое можно попробовать. На главном экране он приветствует при входе и отвечает на действия. В обучении подпрыгивает от нажатия. Обучение и финал можно повторить через кнопку внизу.

Палитра, размеры, состояния и движение описаны в [дизайн-системе](docs/design-system.md). Значения переиспользуются из [design-tokens.css](design-tokens.css).

## Реализация

Проект работает на HTML, CSS и JavaScript без сборки и установки пакетов. Задачи хранятся в `localStorage`. Две вкладки одного браузера получают изменения друг друга. Браузер и веб-окно Telegram используют хранилища своих сред.

В Telegram приложение запрашивает полноэкранный режим на поддерживаемых клиентах, учитывает системные отступы и закрывает окна через кнопку «Назад». [Настройка бота](docs/telegram.md)

## Запуск и проверка

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

[Открыть локальную версию](http://127.0.0.1:8000/) · [Открыть опубликованный пустой список](https://chebaturkin.github.io/todo-list/)

`node --test` проверяет логику задач, календаря и сохранения. В Playwright проверены Chromium, WebKit и Firefox, узкие экраны, выбор даты и времени, удержание строки, клавиатура и уменьшение движения.

## ИИ и открытые источники

Я выбрал визуальные референсы, уточнял сценарии и направлял итерации дизайна. Для реализации и автоматизации проверок в Playwright использовал openai codex.

Сценарии быстрого ввода сверял с [TodoMVC](https://github.com/tastejs/todomvc/blob/master/app-spec.md). Для необязательного планирования смотрел [todo.txt](https://github.com/todotxt/todo.txt) и [Super Productivity](https://github.com/super-productivity/super-productivity/blob/master/docs/wiki/4.04-Schedule-View.md). Для хранения и прокрутки опирался на документацию MDN. Клавиатурное поведение меню и календаря сверял с примерами W3C. [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API/Using_the_Web_Storage_API) · [CSS scroll snap](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll_snap) · [Меню](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) · [Выбор даты](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/)

Шрифт [Onest](https://github.com/google/fonts/tree/main/ofl/onest) распространяется по [SIL Open Font License](assets/OFL-Onest.txt).
