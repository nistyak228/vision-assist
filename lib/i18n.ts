import type { Language } from "@/lib/types";

export type Copy = {
  languageLabel: string;
  readText: string;
  surroundings: string;
  findObject: string;
  repeat: string;
  objectLabel: string;
  objectPlaceholder: string;
  quickObjects: readonly string[];
  voiceInput: string;
  stopListening: string;
  listening: string;
  lookForIt: string;
  cameraStart: string;
  cameraStarting: string;
  cameraReady: string;
  cameraDenied: string;
  cameraMissing: string;
  cameraInsecure: string;
  cameraFailed: string;
  rearCamera: string;
  frontCamera: string;
  cameraOn: string;
  analyzing: string;
  tooBlurry: string;
  tooDark: string;
  tooBoth: string;
  notReady: string;
  needTarget: string;
  voiceUnsupported: string;
  voiceFailed: string;
  nothingToRepeat: string;
  networkError: string;
  configError: string;
  overloadedError: string;
  upstreamError: string;
  badRequest: string;
  transcriptLabel: string;
  confidenceLabel: string;
  high: string;
  medium: string;
  low: string;
  tipLabel: string;
  qualityLabel: string;
  hint: string;
  sharpness: string;
  brightness: string;
  passedCheck: string;
  dismiss: string;
  retry: string;
  switchCamera: string;
  restartCamera: string;
  autoSpeakLabel: string;
  menuLabel: string;
  collapse: string;
  expand: string;
  clearResult: string;
  speakItem: string;
  glare: string;
  speechVoiceMissing: string;
};

export const copy: Record<Language, Copy> = {
  "en-US": {
    languageLabel: "Language",
    readText: "Read Text",
    surroundings: "Around Me",
    findObject: "Find Object",
    repeat: "Repeat Audio",
    objectLabel: "Object to find",
    objectPlaceholder: "For example, keys",
    quickObjects: ["Keys", "Phone", "Wallet", "Earbuds"],
    voiceInput: "Say the object name",
    stopListening: "Stop listening",
    listening: "Listening",
    lookForIt: "Look for it",
    cameraStart: "Turn on camera",
    cameraStarting: "Starting camera",
    cameraReady: "Camera is on. Choose Read Text, Around Me, or Find Object.",
    cameraDenied: "Camera permission is blocked. Allow the camera in the browser settings, then turn it on.",
    cameraMissing: "No camera was found on this device.",
    cameraInsecure: "The camera needs a secure page. Open this app on localhost or HTTPS.",
    cameraFailed: "The camera could not start. Try again.",
    rearCamera: "Rear camera",
    frontCamera: "Front camera",
    cameraOn: "Camera on",
    analyzing: "Analyzing the picture",
    tooBlurry: "The picture is too blurry. Hold the phone steady and try again.",
    tooDark: "The picture is too dark. Move into brighter light and try again.",
    tooBoth: "The picture is blurry and too dark. Hold steady in brighter light and try again.",
    notReady: "The camera is not ready yet. Wait a moment and try again.",
    needTarget: "Say or type the object you want to find.",
    voiceUnsupported: "Voice input is not available in this browser. Type the object name instead.",
    voiceFailed: "Voice input did not work. Type the object name instead.",
    nothingToRepeat: "There is nothing to repeat yet.",
    networkError: "The analysis service could not be reached. Check your connection and try again.",
    configError: "The analysis service is not configured. Add the Gemini API key on the server.",
    overloadedError: "The AI service is temporarily busy. Wait a moment and try again.",
    upstreamError: "The vision service could not read this picture. Try again.",
    badRequest: "The request could not be sent. Try again.",
    transcriptLabel: "Transcript",
    confidenceLabel: "Confidence",
    high: "High",
    medium: "Medium",
    low: "Low",
    tipLabel: "Camera tip",
    qualityLabel: "Image note",
    hint: "Point the camera, then choose a mode below.",
    sharpness: "Sharpness",
    brightness: "Brightness",
    passedCheck: "check passed",
    dismiss: "Dismiss",
    retry: "Retry",
    switchCamera: "Switch camera",
    restartCamera: "Restart camera",
    autoSpeakLabel: "Auto-speak results",
    menuLabel: "Menu",
    collapse: "Collapse",
    expand: "Expand",
    clearResult: "Clear",
    speakItem: "Speak",
    glare: "Glare",
    speechVoiceMissing: "No Kazakh voice on this device. A fallback voice is used.",
  },
  "ru-RU": {
    languageLabel: "Язык",
    readText: "Читать текст",
    surroundings: "Вокруг меня",
    findObject: "Найти предмет",
    repeat: "Повторить звук",
    objectLabel: "Что найти",
    objectPlaceholder: "Например, ключи",
    quickObjects: ["Ключи", "Телефон", "Кошелёк", "Наушники"],
    voiceInput: "Сказать голосом",
    stopListening: "Остановить",
    listening: "Слушаю",
    lookForIt: "Искать",
    cameraStart: "Включить камеру",
    cameraStarting: "Камера включается",
    cameraReady: "Камера включена. Выберите: читать текст, вокруг меня или найти предмет.",
    cameraDenied: "Нет доступа к камере. Разрешите камеру в настройках браузера и включите её.",
    cameraMissing: "Камера не найдена.",
    cameraInsecure: "Камера работает только на защищённой странице. Откройте приложение через localhost или HTTPS.",
    cameraFailed: "Не удалось включить камеру. Попробуйте ещё раз.",
    rearCamera: "Задняя камера",
    frontCamera: "Передняя камера",
    cameraOn: "Камера включена",
    analyzing: "Смотрю на снимок",
    tooBlurry: "Снимок слишком размытый. Держите телефон неподвижно и снимите ещё раз.",
    tooDark: "Слишком темно. Перейдите в более светлое место и снимите ещё раз.",
    tooBoth: "Снимок размытый и слишком тёмный. Держите телефон ровно при хорошем свете и снимите ещё раз.",
    notReady: "Камера ещё не готова. Подождите секунду и попробуйте снова.",
    needTarget: "Скажите или напишите, какой предмет найти.",
    voiceUnsupported: "Голосовой ввод в этом браузере недоступен. Напишите название предмета.",
    voiceFailed: "Не получилось распознать речь. Напишите название предмета.",
    nothingToRepeat: "Пока нечего повторять.",
    networkError: "Нет связи со службой анализа. Проверьте интернет и попробуйте снова.",
    configError: "Служба анализа не настроена. Добавьте ключ Gemini в файл окружения сервера.",
    overloadedError: "Серверы модели временно перегружены. Подождите пару секунд и попробуйте снова.",
    upstreamError: "Не удалось разобрать снимок. Попробуйте ещё раз.",
    badRequest: "Запрос не отправился. Попробуйте ещё раз.",
    transcriptLabel: "Ответ",
    confidenceLabel: "Уверенность",
    high: "Высокая",
    medium: "Средняя",
    low: "Низкая",
    tipLabel: "Совет по съёмке",
    qualityLabel: "Замечание к снимку",
    hint: "Наведите камеру и выберите режим внизу.",
    sharpness: "Резкость",
    brightness: "Яркость",
    passedCheck: "проверка пройдена",
    dismiss: "Закрыть",
    retry: "Повторить",
    switchCamera: "Сменить камеру",
    restartCamera: "Перезапустить камеру",
    autoSpeakLabel: "Автоозвучка ответов",
    menuLabel: "Меню",
    collapse: "Свернуть",
    expand: "Развернуть",
    clearResult: "Очистить",
    speakItem: "Озвучить",
    glare: "Блики",
    speechVoiceMissing: "На устройстве нет казахского голоса. Используется запасной голос.",
  },
  "kk-KZ": {
    languageLabel: "Тіл",
    readText: "Мәтінді оқу",
    surroundings: "Айналамда",
    findObject: "Затты табу",
    repeat: "Дыбысты қайталау",
    objectLabel: "Нені іздейміз",
    objectPlaceholder: "Мысалы, кілт",
    quickObjects: ["Кілт", "Телефон", "Әмиян", "Құлаққап"],
    voiceInput: "Дауыспен айту",
    stopListening: "Тоқтату",
    listening: "Тыңдап тұрмын",
    lookForIt: "Іздеу",
    cameraStart: "Камераны қосу",
    cameraStarting: "Камера қосылып жатыр",
    cameraReady: "Камера қосылды. Мәтінді оқу, айналамда немесе затты табуды таңдаңыз.",
    cameraDenied: "Камераға рұқсат жоқ. Браузер баптауында рұқсат беріп, камераны қосыңыз.",
    cameraMissing: "Камера табылмады.",
    cameraInsecure: "Камера тек қауіпсіз бетте істейді. Қолданбаны localhost немесе HTTPS арқылы ашыңыз.",
    cameraFailed: "Камера қосылмады. Қайта көріңіз.",
    rearCamera: "Артқы камера",
    frontCamera: "Алдыңғы камера",
    cameraOn: "Камера қосулы",
    analyzing: "Суретті қарап жатырмын",
    tooBlurry: "Сурет тым бұлыңғыр. Телефонды қозғалтпай ұстап, қайта түсіріңіз.",
    tooDark: "Тым қараңғы. Жарығырақ жерге өтіп, қайта түсіріңіз.",
    tooBoth: "Сурет бұлыңғыр және тым қараңғы. Телефонды жарықта қозғалтпай ұстап, қайта түсіріңіз.",
    notReady: "Камера әлі дайын емес. Сәл күтіп, қайта көріңіз.",
    needTarget: "Қандай затты іздейтініңізді айтыңыз немесе жазыңыз.",
    voiceUnsupported: "Бұл браузерде дауыспен енгізу жоқ. Заттың атын жазыңыз.",
    voiceFailed: "Дауыс танылмады. Заттың атын жазыңыз.",
    nothingToRepeat: "Қайталайтын дыбыс жоқ.",
    networkError: "Талдау қызметіне қосылу мүмкін болмады. Интернетті тексеріп, қайта көріңіз.",
    configError: "Талдау қызметі бапталмаған. Сервердегі орта файлына Gemini кілтін жазыңыз.",
    overloadedError: "Модель серверлері уақытша жүктелген. Бірнеше секунд күтіп, қайта көріңіз.",
    upstreamError: "Сурет талданбады. Қайта көріңіз.",
    badRequest: "Сұрау жіберілмеді. Қайта көріңіз.",
    transcriptLabel: "Жауап",
    confidenceLabel: "Сенімділік",
    high: "Жоғары",
    medium: "Орташа",
    low: "Төмен",
    tipLabel: "Түсіру кеңесі",
    qualityLabel: "Сурет ескертуі",
    hint: "Камераны бағыттап, төменнен режимді таңдаңыз.",
    sharpness: "Анықтық",
    brightness: "Жарықтық",
    passedCheck: "тексеру өтті",
    dismiss: "Жабу",
    retry: "Қайталау",
    switchCamera: "Камераны ауыстыру",
    restartCamera: "Камераны қайта қосу",
    autoSpeakLabel: "Жауапты автоматты дыбыстау",
    menuLabel: "Мәзір",
    collapse: "Жиыру",
    expand: "Ашу",
    clearResult: "Тазалау",
    speakItem: "Дыбыстау",
    glare: "Шағылыс",
    speechVoiceMissing: "Құрылғыда қазақ дауысы жоқ. Қосалқы дауыс қолданылады.",
  },
};

export const languageOptions: { value: Language; label: string }[] = [
  { value: "en-US", label: "English" },
  { value: "ru-RU", label: "Русский" },
  { value: "kk-KZ", label: "Қазақша" },
];

/** Spoken fallbacks the server returns when the model output is unusable. Plain, TTS-safe text. */
export const serverCopy: Record<Language, { unreadable: string; retakeTip: string; lowTip: string }> = {
  "en-US": {
    unreadable: "I could not get a reliable description of this picture, so I will not guess.",
    retakeTip: "Hold the phone steady about an arm's length away and try again.",
    lowTip: "Move a little closer, avoid glare, and keep the subject in the center.",
  },
  "ru-RU": {
    unreadable: "Не удалось надёжно описать снимок, поэтому я не буду угадывать.",
    retakeTip: "Держите телефон неподвижно на расстоянии вытянутой руки и снимите ещё раз.",
    lowTip: "Поднесите телефон чуть ближе, уберите блики и держите предмет в центре.",
  },
  "kk-KZ": {
    unreadable: "Суретті сенімді сипаттай алмадым, сондықтан болжам жасамаймын.",
    retakeTip: "Телефонды қол созымы қашықтықта қозғалтпай ұстап, қайта түсіріңіз.",
    lowTip: "Сәл жақындап, шағылысты болдырмай, затты ортада ұстаңыз.",
  },
};