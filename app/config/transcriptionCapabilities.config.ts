export const STREAMING_LANGUAGE_CODES = ["en", "es", "fr", "de", "it", "pt", "ar", "da", "nl", "he", "hi", "ja", "vi", "fi", "no", "sv", "tr", "zh", "ko", "ru", "ca", "gl", "ro", "fa", "et", "af", "mr", "ur", "yue", "nn", "xh", "zu"] as const;

// Universal-2 supports 99 languages plus English regional codes; keep aligned with AssemblyAI's catalog.
export const BATCH_LANGUAGE_CODES = [
  "en", "en_au", "en_uk", "en_us", "es", "fr", "de", "it", "pt", "nl", "hi", "ja", "zh", "fi", "ko", "pl", "ru", "tr", "uk", "vi",
  "af", "sq", "am", "ar", "hy", "as", "az", "ba", "eu", "be", "bn", "bs", "br", "bg", "my", "ca", "hr", "cs", "da", "et", "fo", "gl", "ka", "el", "gu", "ht", "ha", "haw", "he", "hu", "is", "id", "jw", "kn", "kk", "km", "lo", "la", "lv", "ln", "lt", "lb", "mk", "mg", "ms", "ml", "mt", "mi", "mr", "mn", "ne", "no", "nn", "oc", "pa", "ps", "fa", "ro", "sa", "sr", "sn", "sd", "si", "sk", "sl", "so", "su", "sw", "sv", "tl", "tg", "ta", "tt", "te", "th", "bo", "tk", "ur", "uz", "cy", "yi", "yo",
] as const;

export const BATCH_SPEECH_MODELS = ["assemblyai-stt-3-7", "universal-2"] as const;
