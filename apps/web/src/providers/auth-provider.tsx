"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  LanguagePreference,
  ThemePreference,
  type AuthUserDto,
  type DealerProfileDto,
  type LoginInput,
  type RegisterInput,
} from "@repo/shared";
import { ToastProvider } from "@/components/toast-provider";
import { ApiClientError, authApi, usersApi } from "@/lib/api";
import {
  getDictionary,
  interpolate,
  type TranslationDictionary,
} from "@/lib/i18n";
import { notify } from "@/lib/toast";

const LANGUAGE_STORAGE_KEY = "motorbay_lang";
const THEME_STORAGE_KEY = "motorbay_theme";

function parseStoredLanguage(value: string | null): LanguagePreference | null {
  if (value === LanguagePreference.TR) return LanguagePreference.TR;
  if (value === LanguagePreference.EN) return LanguagePreference.EN;
  return null;
}

function parseStoredTheme(value: string | null): ThemePreference | null {
  if (value === ThemePreference.DARK) return ThemePreference.DARK;
  if (value === ThemePreference.LIGHT) return ThemePreference.LIGHT;
  return null;
}

function persistLanguageLocally(lang: LanguagePreference | null): void {
  try {
    if (lang) {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } else {
      window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode failures
  }
}

function persistThemeLocally(theme: ThemePreference | null): void {
  try {
    if (theme) {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } else {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode failures
  }
}

interface AuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  theme: ThemePreference;
  language: LanguagePreference;
  login: (input: LoginInput) => Promise<AuthUserDto>;
  register: (input: RegisterInput) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUserDto | null>;
  setUserState: (user: AuthUserDto | null) => void;
  updateDealerProfileState: (dealerProfile: DealerProfileDto) => void;
  updateTheme: (nextTheme: ThemePreference) => Promise<void>;
  updateLanguage: (nextLanguage: LanguagePreference) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [themeOverride, setThemeOverride] = useState<ThemePreference | null>(
    null,
  );
  const [languageOverride, setLanguageOverride] =
    useState<LanguagePreference | null>(null);
  const [cachedLanguage, setCachedLanguage] =
    useState<LanguagePreference | null>(null);
  const [cachedTheme, setCachedTheme] = useState<ThemePreference | null>(null);

  const theme: ThemePreference =
    themeOverride ??
    user?.themePreference ??
    cachedTheme ??
    ThemePreference.LIGHT;

  const language: LanguagePreference =
    languageOverride ??
    user?.languagePreference ??
    cachedLanguage ??
    LanguagePreference.EN;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === ThemePreference.DARK) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang =
      language === LanguagePreference.TR ? "tr" : "en";
  }, [language]);

  const refreshUser = useCallback(async (): Promise<AuthUserDto | null> => {
    try {
      const data = await authApi.me();
      setUser(data.user);
      setThemeOverride(null);
      setLanguageOverride(null);
      setCachedLanguage(null);
      setCachedTheme(null);
      persistLanguageLocally(
        data.user.languagePreference ?? LanguagePreference.EN,
      );
      persistThemeLocally(data.user.themePreference ?? ThemePreference.LIGHT);
      return data.user;
    } catch {
      setUser(null);
      setThemeOverride(null);
      setLanguageOverride(null);
      return null;
    }
  }, []);

  useEffect(() => {
    // Hydration-safe read of cached language & theme for reloads and guests
    try {
      const storedLang = parseStoredLanguage(
        window.localStorage.getItem(LANGUAGE_STORAGE_KEY),
      );
      if (storedLang) {
        setCachedLanguage(storedLang);
      }
      const storedTheme = parseStoredTheme(
        window.localStorage.getItem(THEME_STORAGE_KEY),
      );
      if (storedTheme) {
        setCachedTheme(storedTheme);
      }
    } catch {
      // Ignore storage access errors
    }

    let active = true;
    (async () => {
      try {
        const data = await authApi.me();
        if (active) {
          setUser(data.user);
          setCachedLanguage(null);
          setCachedTheme(null);
          persistLanguageLocally(
            data.user.languagePreference ?? LanguagePreference.EN,
          );
          persistThemeLocally(
            data.user.themePreference ?? ThemePreference.LIGHT,
          );
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput): Promise<AuthUserDto> => {
    const session = await authApi.login(input);
    setUser(session.user);
    setThemeOverride(null);
    setLanguageOverride(null);
    setCachedLanguage(null);
    setCachedTheme(null);
    persistLanguageLocally(
      session.user.languagePreference ?? LanguagePreference.EN,
    );
    persistThemeLocally(session.user.themePreference ?? ThemePreference.LIGHT);
    return session.user;
  }, []);

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthUserDto> => {
      const session = await authApi.register(input);
      setUser(session.user);
      setThemeOverride(null);
      setLanguageOverride(null);
      setCachedLanguage(null);
      setCachedTheme(null);
      persistLanguageLocally(
        session.user.languagePreference ?? LanguagePreference.EN,
      );
      persistThemeLocally(
        session.user.themePreference ?? ThemePreference.LIGHT,
      );
      return session.user;
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    const signOutMessage = getDictionary(language).nav.signedOutToast;
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network call fails
    }
    setUser(null);
    setThemeOverride(null);
    setLanguageOverride(null);
    setCachedLanguage(null);
    setCachedTheme(null);
    persistLanguageLocally(null);
    persistThemeLocally(null);
    notify.info(signOutMessage);
  }, [language]);

  const updateDealerProfileState = useCallback(
    (dealerProfile: DealerProfileDto) => {
      setUser((prev) => (prev ? { ...prev, dealerProfile } : prev));
    },
    [],
  );

  const updateTheme = useCallback(
    async (nextTheme: ThemePreference): Promise<void> => {
      const previousTheme =
        user?.themePreference ?? cachedTheme ?? ThemePreference.LIGHT;
      const dict = getDictionary(language);
      setThemeOverride(nextTheme);
      persistThemeLocally(nextTheme);

      if (!user) {
        return;
      }

      try {
        const data = await usersApi.updateMe({ themePreference: nextTheme });
        setUser(data.user);
        setThemeOverride(null);
        setCachedTheme(null);
        persistThemeLocally(data.user.themePreference ?? nextTheme);
        notify.success(
          nextTheme === ThemePreference.DARK
            ? dict.theme.savedDark
            : dict.theme.savedLight,
        );
      } catch (error) {
        setThemeOverride(previousTheme);
        persistThemeLocally(previousTheme);
        const message =
          error instanceof ApiClientError
            ? error.message
            : dict.theme.saveFailed;
        notify.error(message);
      }
    },
    [user, cachedTheme, language],
  );

  const updateLanguage = useCallback(
    async (nextLanguage: LanguagePreference): Promise<void> => {
      const previousLanguage =
        user?.languagePreference ?? cachedLanguage ?? LanguagePreference.EN;
      setLanguageOverride(nextLanguage);
      persistLanguageLocally(nextLanguage);

      if (!user) {
        return;
      }

      const nextDict = getDictionary(nextLanguage);
      try {
        const data = await usersApi.updateMe({
          languagePreference: nextLanguage,
        });
        setUser(data.user);
        setLanguageOverride(null);
        setCachedLanguage(null);
        persistLanguageLocally(data.user.languagePreference ?? nextLanguage);
        notify.success(
          nextLanguage === LanguagePreference.TR
            ? nextDict.language.savedTr
            : nextDict.language.savedEn,
        );
      } catch (error) {
        setLanguageOverride(previousLanguage);
        persistLanguageLocally(previousLanguage);
        const fallbackDict = getDictionary(previousLanguage);
        const message =
          error instanceof ApiClientError
            ? error.message
            : fallbackDict.language.saveFailed;
        notify.error(message);
      }
    },
    [user, cachedLanguage],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      theme,
      language,
      login,
      register,
      logout,
      refreshUser,
      setUserState: setUser,
      updateDealerProfileState,
      updateTheme,
      updateLanguage,
    }),
    [
      user,
      isLoading,
      theme,
      language,
      login,
      register,
      logout,
      refreshUser,
      updateDealerProfileState,
      updateTheme,
      updateLanguage,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <ToastProvider theme={theme === ThemePreference.DARK ? "dark" : "light"} />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export interface I18nValue {
  language: LanguagePreference;
  dict: TranslationDictionary;
  fmt: typeof interpolate;
  updateLanguage: (nextLanguage: LanguagePreference) => Promise<void>;
}

const noopUpdateLanguage = async () => {};

export function useI18n(): I18nValue {
  const ctx = useContext(AuthContext);
  const language = ctx?.language ?? LanguagePreference.EN;
  const updateLanguage = ctx?.updateLanguage ?? noopUpdateLanguage;

  return useMemo<I18nValue>(
    () => ({
      language,
      dict: getDictionary(language),
      fmt: interpolate,
      updateLanguage,
    }),
    [language, updateLanguage],
  );
}
