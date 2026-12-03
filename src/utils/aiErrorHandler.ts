/**
 * AI Error Handler Utility
 * Maps technical Gemini API errors to user-friendly and farmer-friendly Hindi messages.
 * Strictly adheres to Rule 4: NO EMOJIS IN UI - Professional text only.
 */

export interface FriendlyError {
  message: string;
  type: 'key_missing' | 'key_invalid' | 'network' | 'quota' | 'server' | 'permission_denied' | 'timeout' | 'unknown';
  originalError?: any;
}

export const getFriendlyAiError = (error: any): FriendlyError => {
  const isErrorEvent =
    (typeof ErrorEvent !== 'undefined' && error instanceof ErrorEvent) ||
    Object.prototype.toString.call(error) === '[object ErrorEvent]';
  const isCloseEvent =
    (typeof CloseEvent !== 'undefined' && error instanceof CloseEvent) ||
    Object.prototype.toString.call(error) === '[object CloseEvent]';

  const extractedMessage = [
    error?.message,
    error?.reason,
    error?.error?.message,
    typeof error?.code !== 'undefined' ? `code ${error.code}` : '',
    typeof error === 'string' ? error : '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const errorString = extractedMessage || String(error || '');
  const lowerStr = errorString.toLowerCase();

  // 0. Request Timeout / Abort
  if (
    errorString.includes('AI_REQUEST_TIMEOUT') ||
    error?.name === 'AbortError' ||
    lowerStr.includes('timeout') ||
    lowerStr.includes('timed out')
  ) {
    return {
      type: 'timeout',
      message: 'जवाब आने में सामान्य से अधिक समय लग रहा है। कृपया इंटरनेट जाँचें और "पुनः प्रयास करें" दबाएँ।',
      originalError: error
    };
  }

  // 1. Missing API Key
  if (
    errorString.includes('GEMINI_KEY_NOT_SET') || 
    errorString.includes('API_KEY_MISSING') || 
    errorString.includes('USER_API_KEY_MISSING')
  ) {
    return {
      type: 'key_missing',
      message: 'कृपया प्रोफाइल में अपनी Gemini API Key जोड़ें।',
      originalError: error
    };
  }

  // 2. High Demand / Server Overload (503 / UNAVAILABLE) - VERY COMMON DURING EVENING/NIGHT PEAK US HOURS
  if (
    errorString.includes('503') ||
    errorString.includes('UNAVAILABLE') ||
    lowerStr.includes('high demand') ||
    lowerStr.includes('spikes in demand') ||
    lowerStr.includes('service unavailable') ||
    lowerStr.includes('temporarily unavailable')
  ) {
    return {
      type: 'server',
      message: 'Google AI सर्वर पर इस समय भारी ट्रैफिक (High Demand) है। आपकी API Key बिल्कुल सही है, कृपया 1-2 मिनट बाद पुनः प्रयास करें।',
      originalError: error
    };
  }

  // 3. API limit / Quota exceeded (429 / RESOURCE_EXHAUSTED)
  if (
    errorString.includes('429') || 
    errorString.includes('RESOURCE_EXHAUSTED') || 
    lowerStr.includes('quota') ||
    lowerStr.includes('resource_exhausted') ||
    lowerStr.includes('rate limit')
  ) {
    const isPerMinuteOnly =
      (lowerStr.includes('minute') || lowerStr.includes('rpm') || lowerStr.includes('rate limit')) &&
      !lowerStr.includes('perday') &&
      !lowerStr.includes('per day') &&
      !lowerStr.includes('daily');

    if (isPerMinuteOnly) {
      return {
        type: 'quota',
        message: 'प्रति मिनट रफ़्तार सीमा (Rate Limit) पूरी हुई है। आपकी आज की दैनिक लिमिट अभी बची है — कृपया 30–60 सेकंड रुककर "पुनः प्रयास करें" दबाएँ।',
        originalError: error
      };
    }

    return {
      type: 'quota',
      message: 'दैनिक फ्री कोटा समाप्त: आपकी Key का आज का कोटा पूरा हो चुका है। यह भारतीय समयानुसार दोपहर 12:30 बजे (Midnight PT) स्वतः रीसेट हो जाएगा।',
      originalError: error
    };
  }

  // 4. Invalid / Blocked / Leaked API Key
  if (
    errorString.includes('API_KEY_INVALID') ||
    errorString.includes('API_KEY_SERVICE_BLOCKED') ||
    errorString.includes('PERMISSION_DENIED') ||
    errorString.includes('403') ||
    lowerStr.includes('api key not valid') ||
    lowerStr.includes('api_key_invalid') ||
    lowerStr.includes('reported as leaked') ||
    lowerStr.includes('permission_denied') ||
    (lowerStr.includes('api key') && (lowerStr.includes('not found') || lowerStr.includes('invalid') || lowerStr.includes('expired') || lowerStr.includes('blocked')))
  ) {
    return {
      type: 'key_invalid',
      message: 'कृपया अपनी API Key जांचें। Google AI Studio से सही और सक्रिय Gemini API Key दर्ज करें।',
      originalError: error
    };
  }

  // 5. Internet / Network Connectivity
  if (
    (typeof navigator !== 'undefined' && !navigator.onLine) || 
    errorString.includes('fetch') || 
    errorString.includes('Network Error') ||
    errorString.includes('Failed to fetch')
  ) {
    return {
      type: 'network',
      message: 'इंटरनेट कनेक्शन उपलब्ध नहीं है। कृपया अपना नेटवर्क जांचें।',
      originalError: error
    };
  }

  // 6. Live API Model / Tool / Setup Errors (WebSocket 1007 / 1008 / 404)
  if (
    errorString.includes('1008') ||
    errorString.includes('NOT_FOUND') ||
    lowerStr.includes('not supported for bidigeneratecontent') ||
    (lowerStr.includes('model') && (lowerStr.includes('not found') || lowerStr.includes('not supported')))
  ) {
    return {
      type: 'server',
      message: 'AI वॉयस कॉल सेवा अभी उपलब्ध नहीं हो पा रही है। कृपया थोड़ी देर बाद "फिर से कोशिश करें" दबाएँ।',
      originalError: error
    };
  }

  if (
    errorString.includes('1007') ||
    errorString.includes('INVALID_ARGUMENT') ||
    lowerStr.includes('invalid argument')
  ) {
    return {
      type: 'server',
      message: 'वॉयस कॉल की सेटिंग सर्वर से मेल नहीं खाई। कृपया पेज रीफ्रेश करके फिर से कोशिश करें।',
      originalError: error
    };
  }

  // 7. Live WebSocket Transport / Unexpected Closure
  if (
    isErrorEvent ||
    isCloseEvent ||
    errorString.includes('1006') ||
    errorString.includes('1011') ||
    lowerStr.includes('live connection') ||
    lowerStr.includes('websocket') ||
    lowerStr.includes('abnormal closure')
  ) {
    return {
      type: 'network',
      message: 'लाइव वॉयस कॉल सर्वर से जुड़ने में दिक्कत आई। कृपया अपना इंटरनेट जांचें और "फिर से कोशिश करें" दबाएँ।',
      originalError: error
    };
  }

  // 8. Browser Audio / Microphone Hardware Compatibility
  if (
    error?.name === 'NotSupportedError' ||
    error?.name === 'NotReadableError' ||
    lowerStr.includes('audiocontext') ||
    lowerStr.includes('samplerate') ||
    lowerStr.includes('could not start audio source')
  ) {
    return {
      type: 'server',
      message: 'फोन के माइक या ऑडियो सिस्टम को शुरू करने में दिक्कत आई। कृपया अन्य कॉल/रिकॉर्डिंग ऐप बंद करके Chrome में फिर कोशिश करें।',
      originalError: error
    };
  }

  // 9. General Server Issues / Payload Too Large
  if (
    errorString.includes('413') ||
    lowerStr.includes('payload too large') ||
    lowerStr.includes('request entity too large') ||
    lowerStr.includes('size exceeds')
  ) {
    return {
      type: 'server',
      message: 'फोटो का साइज बहुत बड़ा है। कृपया कम रेज़ोल्यूशन या साफ क्रॉप की गई फोटो चुनें।',
      originalError: error
    };
  }

  if (
    errorString.includes('500') || 
    errorString.includes('deadline exceeded')
  ) {
    return {
      type: 'server',
      message: 'AI सेवा अस्थायी रूप से व्यस्त है। कृपया कुछ क्षण बाद पुनः प्रयास करें।',
      originalError: error
    };
  }

  // 10. Media / Microphone Permission
  if (
    error?.name === 'NotAllowedError' ||
    error?.name === 'PermissionDeniedError' ||
    errorString.includes('NotAllowedError') ||
    errorString.includes('PermissionDeniedError') ||
    lowerStr.includes('permission denied')
  ) {
    return {
      type: 'permission_denied',
      message: 'माइक या कैमरा एक्सेस की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग्स में जाकर अनुमति दें।',
      originalError: error
    };
  }

  // Default fallback
  return {
    type: 'unknown',
    message: 'कुछ तकनीकी समस्या हुई है। कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    originalError: error
  };
};
