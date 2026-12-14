import type { Locale } from './config'

/**
 * Texts for the error and "page not found" screens, in both languages.
 * Kept apart from the big dictionaries: the error screen is a client component,
 * and it must not pull both full dictionaries into every page's bundle.
 */
export const FALLBACK: Record<Locale, { errorTitle: string; errorText: string; retry: string; notFoundTitle: string; notFoundText: string; home: string; opportunities: string }> = {
  ru: {
    errorTitle: 'Страница не открылась',
    errorText: 'Ошибка на нашей стороне. Повторить можно через минуту.',
    retry: 'Попробовать снова',
    notFoundTitle: 'Такой страницы нет',
    notFoundText: 'Возможно, ссылка устарела или в адресе опечатка.',
    home: 'Главная',
    opportunities: 'Приглашения',
  },
  kk: {
    errorTitle: 'Бет ашылмады',
    errorText: 'Біз жақта қате шықты. Бір минуттан кейін қайталауға болады.',
    retry: 'Қайта көру',
    notFoundTitle: 'Мұндай бет жоқ',
    notFoundText: 'Сілтеме ескірген не мекенжайда қате болуы мүмкін.',
    home: 'Басты бет',
    opportunities: 'Шақырулар',
  },
}
