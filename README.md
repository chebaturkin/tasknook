# Твой Задачник

Список дел с календарём, коротким обучением и Рыжиком. Задачи сохраняются после перезагрузки. Приложение открывается в браузере и в Telegram.

[Демо с примерами](https://chebaturkin.github.io/todo-list/?example=1) · [Telegram Mini App](https://t.me/TaskNookBot?startapp) · [Кейс в PDF](docs/case-study.pdf)

![Твой Задачник на десктопе. Календарь, поле ввода и задачи по датам](docs/screenshots/desktop.png)

| Мобильный список | Редактор | Первый урок |
| --- | --- | --- |
| ![Список на мобильном](docs/screenshots/mobile.png) | ![Планирование в редакторе задачи](docs/screenshots/editor.png) | ![Рыжик показывает, где запланировать задачу](docs/screenshots/guide.png) |

## Как устроен интерфейс

- Для новой задачи хватит названия. Дату, время, длительность и иконку можно добавить при создании или в редакторе.
- Нажатие на название или галочку меняет статус. Кнопка справа открывает детали. На телефоне тот же статус можно поменять свайпом вправо. Свайп влево открывает удаление с возможностью отмены.
- Выбранный день вырастает и встаёт в центр календаря. Общий список сгруппирован по датам, поиск и дополнительные фильтры находятся у заголовка.
- Рыжик ведёт от планирования и календаря к двум свайпам на учебной задаче. На главном экране он отвечает на нажатие, а в обучении подпрыгивает. Обучение и финал можно повторить через кнопку внизу.

Палитра, размеры, состояния и движение описаны в [дизайн-системе](docs/design-system.md). Значения переиспользуются из [design-tokens.css](design-tokens.css).

## Реализация

Проект работает на HTML, CSS и JavaScript без сборки и установки пакетов. Задачи хранятся в `localStorage`. Две вкладки одного браузера получают изменения друг друга. Браузер и веб-окно Telegram используют хранилища своих сред.

В Telegram приложение запрашивает полноэкранный режим на поддерживаемых клиентах, учитывает системные отступы и закрывает окна через кнопку «Назад». [Настройка бота](docs/telegram.md)

## Запуск и проверка

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

[Открыть локальную версию](http://127.0.0.1:8000/) · [Открыть опубликованный пустой список](https://chebaturkin.github.io/todo-list/)

`node --test` проверяет логику задач, календаря и сохранения. В Playwright проверены Chromium, WebKit и Firefox, узкие экраны, рамки нативных полей, жесты, клавиатура и уменьшение движения.

## ИИ и открытые источники

Я выбрал визуальные референсы, уточнял сценарии и направлял итерации дизайна. OpenAI Codex использовал для реализации и автоматизации проверок через Playwright.

Сценарии быстрого ввода сверял с [TodoMVC](https://github.com/tastejs/todomvc/blob/master/app-spec.md). Для необязательного планирования смотрел [todo.txt](https://github.com/todotxt/todo.txt) и [Super Productivity](https://github.com/super-productivity/super-productivity/blob/master/docs/wiki/4.04-Schedule-View.md). Реализация хранения и жестов опирается на [MDN Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API/Using_the_Web_Storage_API), [CSS scroll snap](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll_snap) и [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action).

Шрифт [Onest](https://github.com/google/fonts/tree/main/ofl/onest) распространяется по [SIL Open Font License](assets/OFL-Onest.txt).
