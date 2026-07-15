import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { enMessages } from './en'
import { zhCNMessages } from './zh-CN'
import type { I18nMessages } from './types'
import { useSettingsStore } from '@/stores/settings-store'

const I18nContext = createContext<I18nMessages>(enMessages)

const BUILTIN_LOCALES: Record<string, I18nMessages> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
}

export interface I18nProviderProps {
  children: ReactNode
}

/**
 * Reads the current language from settings-store and provides translations
 * to all descendant components via React Context.
 */
export function I18nProvider({ children }: I18nProviderProps) {
  const language = useSettingsStore((s) => s.settings.language)

  const messages = useMemo(() => {
    return BUILTIN_LOCALES[language] ?? enMessages
  }, [language])

  return <I18nContext.Provider value={messages}>{children}</I18nContext.Provider>
}

/**
 * Returns the current translation messages object.
 * Falls back to English when no provider is mounted.
 */
export function useI18n(): I18nMessages {
  return useContext(I18nContext)
}
