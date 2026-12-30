import { useEffect, useState } from 'react';
import { safeGetItem, safeSetItem } from '../utils/storage';
import { resetAiClient } from '../services/geminiService';

const THEME_KEY = 'notepad_theme';
const NOTE_STYLE_KEY = 'notepad_note_style';
const REMINDER_STYLE_KEY = 'notepad_reminder_style';
const WHITE_TEXT_KEY = 'notepad_white_text_v2';
const COLORED_HEADER_KEY = 'notepad_colored_header';
const SHOW_WEATHER_KEY = 'notepad_show_weather';
const SHOW_MOON_KEY = 'notepad_show_moon_phase';
const SHOW_SUN_KEY = 'notepad_show_sun_times';
const ACCENT_COLOR_KEY = 'notepad_accent_color';
const EDITOR_FONT_KEY = 'notepad_editor_font';
const EDITOR_FONT_SIZE_KEY = 'notepad_editor_font_size';
const EDITOR_WIDTH_KEY = 'notepad_editor_width';
const ATTACHMENT_FOLDER_KEY = 'notepad_attachment_folder';
const GEMINI_KEY_STORAGE = 'gemini_api_key';

export type AppTheme = 'light' | 'medium' | 'dark' | 'black';
export type AccentColor = 'sky' | 'violet' | 'emerald' | 'amber' | 'rose';

export function useSettings() {
  const [geminiKey, setGeminiKey] = useState(() => safeGetItem(GEMINI_KEY_STORAGE) || '');

  const [theme, setTheme] = useState<AppTheme>(() => {
    const saved = safeGetItem(THEME_KEY);
    if (saved === 'light' || saved === 'medium' || saved === 'dark' || saved === 'black') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [noteStyle, setNoteStyle] = useState<'modern' | 'bordered'>(() => {
    return (safeGetItem(NOTE_STYLE_KEY) as 'modern' | 'bordered') || 'bordered';
  });

  const [reminderStyle, setReminderStyle] = useState<'modern' | 'bordered'>(() => {
    return (safeGetItem(REMINDER_STYLE_KEY) as 'modern' | 'bordered') || 'bordered';
  });

  const [useWhiteText, setUseWhiteText] = useState<boolean>(() => safeGetItem(WHITE_TEXT_KEY) !== 'false');
  const [coloredEditorHeader, setColoredEditorHeader] = useState<boolean>(
    () => safeGetItem(COLORED_HEADER_KEY) !== 'false'
  );
  const [showWeather, setShowWeather] = useState<boolean>(() => safeGetItem(SHOW_WEATHER_KEY) !== 'false');
  const [showMoonPhase, setShowMoonPhase] = useState<boolean>(() => safeGetItem(SHOW_MOON_KEY) !== 'false');
  const [showSunTimes, setShowSunTimes] = useState<boolean>(() => safeGetItem(SHOW_SUN_KEY) !== 'false');

  const [accentColor, setAccentColor] = useState<AccentColor>(() => {
    const saved = safeGetItem(ACCENT_COLOR_KEY);
    if (saved === 'sky' || saved === 'violet' || saved === 'emerald' || saved === 'amber' || saved === 'rose') {
      return saved;
    }
    return 'sky';
  });

  const [editorFont, setEditorFont] = useState<'sans' | 'serif' | 'mono'>(() => {
    const saved = safeGetItem(EDITOR_FONT_KEY);
    return saved === 'serif' || saved === 'mono' ? saved : 'sans';
  });

  const [editorFontSize, setEditorFontSize] = useState<'sm' | 'md' | 'lg'>(() => {
    const saved = safeGetItem(EDITOR_FONT_SIZE_KEY);
    return saved === 'sm' || saved === 'lg' ? saved : 'md';
  });

  const [editorWidth, setEditorWidth] = useState<'full' | 'prose'>(() => {
    return safeGetItem(EDITOR_WIDTH_KEY) === 'prose' ? 'prose' : 'full';
  });

  const [attachmentFolder, setAttachmentFolder] = useState<string>(
    () => safeGetItem(ATTACHMENT_FOLDER_KEY) || ''
  );

  useEffect(() => {
    safeSetItem(GEMINI_KEY_STORAGE, geminiKey);
    resetAiClient();
  }, [geminiKey]);

  useEffect(() => {
    safeSetItem(THEME_KEY, theme);
    document.documentElement.classList.remove('light', 'medium', 'dark', 'black');
    document.documentElement.classList.add(theme);

    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.setAttribute('name', 'theme-color');
      document.head.appendChild(metaThemeColor);
    }

    if (theme === 'dark' || theme === 'medium' || theme === 'black') {
      document.documentElement.classList.add('dark');
      const color = theme === 'black' ? '#000000' : theme === 'medium' ? '#16181d' : '#08090c';
      metaThemeColor.setAttribute('content', color);
    } else {
      document.documentElement.classList.remove('dark');
      metaThemeColor.setAttribute('content', '#ffffff');
    }
  }, [theme]);

  useEffect(() => safeSetItem(NOTE_STYLE_KEY, noteStyle), [noteStyle]);
  useEffect(() => safeSetItem(REMINDER_STYLE_KEY, reminderStyle), [reminderStyle]);
  useEffect(() => safeSetItem(WHITE_TEXT_KEY, String(useWhiteText)), [useWhiteText]);
  useEffect(() => safeSetItem(COLORED_HEADER_KEY, String(coloredEditorHeader)), [coloredEditorHeader]);
  useEffect(() => safeSetItem(SHOW_WEATHER_KEY, String(showWeather)), [showWeather]);
  useEffect(() => safeSetItem(SHOW_MOON_KEY, String(showMoonPhase)), [showMoonPhase]);
  useEffect(() => safeSetItem(SHOW_SUN_KEY, String(showSunTimes)), [showSunTimes]);

  useEffect(() => {
    safeSetItem(ACCENT_COLOR_KEY, accentColor);
    document.documentElement.classList.remove('accent-violet', 'accent-emerald', 'accent-amber', 'accent-rose');
    if (accentColor !== 'sky') {
      document.documentElement.classList.add(`accent-${accentColor}`);
    }
  }, [accentColor]);

  useEffect(() => safeSetItem(EDITOR_FONT_KEY, editorFont), [editorFont]);
  useEffect(() => safeSetItem(EDITOR_FONT_SIZE_KEY, editorFontSize), [editorFontSize]);
  useEffect(() => safeSetItem(EDITOR_WIDTH_KEY, editorWidth), [editorWidth]);
  useEffect(() => safeSetItem(ATTACHMENT_FOLDER_KEY, attachmentFolder), [attachmentFolder]);

  return {
    geminiKey,
    setGeminiKey,
    theme,
    setTheme,
    noteStyle,
    setNoteStyle,
    reminderStyle,
    setReminderStyle,
    useWhiteText,
    setUseWhiteText,
    coloredEditorHeader,
    setColoredEditorHeader,
    showWeather,
    setShowWeather,
    showMoonPhase,
    setShowMoonPhase,
    showSunTimes,
    setShowSunTimes,
    accentColor,
    setAccentColor,
    editorFont,
    setEditorFont,
    editorFontSize,
    setEditorFontSize,
    editorWidth,
    setEditorWidth,
    attachmentFolder,
    setAttachmentFolder,
  };
}
