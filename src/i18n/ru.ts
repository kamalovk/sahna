export const ru = {
  appName: 'Sahna',
  wordmark: 'sahna',
  tabs: {
    label: 'Основная навигация',
    events: 'Афиша',
    search: 'Поиск',
    tickets: 'Билеты',
    profile: 'Профиль',
  },
  screens: {
    login: 'Вход',
    loginCode: 'Введите код',
    checkout: 'Оформление',
    ticket: 'Мой билет',
    tickets: 'Билеты',
    returnTicket: 'Вернуть билет',
    createEvent: 'Новое событие',
    createTickets: 'Билеты',
  },
  stub: 'Экран ещё не сделан',
  afisha: {
    title: 'Что\u00A0идёт на\u00A0этой неделе',
    search: 'Поиск',
    searchPlaceholder: 'Артист, клуб или событие',
    categoriesLabel: 'Категории',
    categories: {
      all: 'Все',
      music: 'Музыка',
      clubs: 'Клубы',
      standup: 'Стендап',
      theatre: 'Театр',
    },
    loading: 'Загрузка…',
    noEvents: 'Пока нет предстоящих событий.',
    emptyTitle: 'Ничего не нашлось',
    emptyText: 'Попробуйте другой запрос или категорию.',
    reset: 'Сбросить фильтры',
    loadError: 'Не удалось загрузить афишу.',
    retry: 'Повторить',
  },
  eventPage: {
    back: 'Назад',
    share: 'Поделиться',
    linkCopied: 'Ссылка скопирована',
    shareFailed: 'Не удалось поделиться',
    age: (limit: number) => `${limit}+`,
    doors: (time: string) => `Двери в ${time}`,
    returnTitle: 'Не можете пойти?',
    returnText: 'Верните билет по номиналу — его купит следующий из листа ожидания.',
    feesIncluded: 'сборы включены',
    buy: 'Купить билет',
    notFoundTitle: 'Событие не найдено',
    notFoundText: 'Возможно, ссылка устарела.',
    toAfisha: 'На афишу',
    loadError: 'Не удалось загрузить событие.',
  },
  checkout: {
    tickets: 'Билеты',
    limit: (max: number) => `До ${max} на один аккаунт`,
    ticketLine: (count: number) => `Билет × ${count}`,
    fee: 'Сервисный сбор',
    feeIncluded: 'включён в цену',
    total: 'Итого',
    payment: 'Оплата',
    methods: { kaspi: 'Kaspi Pay', card: 'Банковская карта', apple: 'Apple Pay' },
    pay: (sum: string) => `Оплатить ${sum}`,
    paying: 'Оплата…',
    payError: 'Не удалось провести оплату. Попробуйте ещё раз.',
    pastTitle: 'Событие уже прошло',
    left: (count: number) => `можно ещё ${count}`,
    limitTitle: 'Лимит билетов исчерпан',
    limitText: (max: number) => `На один аккаунт можно купить не больше ${max} билетов на событие.`,
    toTickets: 'Мои билеты',
  },
  tickets: {
    tabsLabel: 'Когда',
    upcoming: 'Предстоящие',
    past: 'Прошедшие',
    count: (n: number) => {
      const word =
        n % 10 === 1 && n % 100 !== 11
          ? 'билет'
          : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)
            ? 'билета'
            : 'билетов'
      return `${n} ${word}`
    },
    open: 'Открыть',
    giveBack: 'Вернуть билет',
    forEvent: (action: string, title: string) => `${action}: ${title}`,
    emptyUpcoming: 'Пока нет предстоящих билетов.',
    emptyPast: 'Прошедших событий пока нет.',
    loadError: 'Не удалось загрузить билеты.',
  },
  date: {
    weekdaysFull: [
      'Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота',
    ],
    monthsOf: [
      'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
      'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
    ],
    weekdays: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    months: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  },
  stepper: {
    decrease: (label: string) => `${label}: меньше`,
    increase: (label: string) => `${label}: больше`,
  },
  event: {
    priceFrom: (price: string) => `от ${price}`,
  },
}

export type Dictionary = typeof ru
