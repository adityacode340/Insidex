const THEME_STORAGE_KEY = "insidexTheme";

export function getThemePreference() {
  return localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
}

export function applyTheme(theme) {
  const preference = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = preference;
  localStorage.setItem(THEME_STORAGE_KEY, preference);
  return preference;
}
