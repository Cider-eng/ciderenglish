export interface SpeakingEvalResult {
  accuracyPercent: number;
  passed: boolean;
  wordMatches: { word: string; matched: boolean }[];
}

export function speakEnglish(text: string, rate = 0.92): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = rate;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang === 'en-US' && v.localService) ||
        voices.find((v) => v.lang.startsWith('en-US')) ||
        voices.find((v) => v.lang.startsWith('en'));

      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

const CONTRACTION_MAP: Record<string, string> = {
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "that's": 'that is',
  "what's": 'what is',
  "who's": 'who is',
  "there's": 'there is',
  "let's": 'let us',
  "don't": 'do not',
  "didn't": 'did not',
  "doesn't": 'does not',
  "can't": 'cannot',
  "won't": 'will not',
  "i'll": 'i will',
  "we'll": 'we will',
  "you'll": 'you will',
  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
};

function normalizeWords(input: string): string[] {
  let cleaned = input
    .toLowerCase()
    .replace(/[.,!?;:"()\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [contracted, expanded] of Object.entries(CONTRACTION_MAP)) {
    const regex = new RegExp(`\\b${contracted}\\b`, 'g');
    cleaned = cleaned.replace(regex, expanded);
  }

  return cleaned
    .replace(/'/g, '')
    .split(' ')
    .filter(Boolean);
}

export function evaluateSpeakingAccuracy(spoken: string, target: string): SpeakingEvalResult {
  const targetDisplayWords = target.trim().split(/\s+/).filter(Boolean);
  const targetNorm = normalizeWords(target);
  const spokenNorm = normalizeWords(spoken);

  if (targetNorm.length === 0) {
    return { accuracyPercent: 100, passed: true, wordMatches: [] };
  }

  if (spokenNorm.length === 0) {
    return {
      accuracyPercent: 0,
      passed: false,
      wordMatches: targetDisplayWords.map((word) => ({ word, matched: false })),
    };
  }

  // Compute Longest Common Subsequence (LCS) over normalized words
  const m = targetNorm.length;
  const n = spokenNorm.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      if (targetNorm[i - 1] === spokenNorm[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to see which normalized target words matched
  const matchedIndices = new Set<number>();
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (targetNorm[i - 1] === spokenNorm[j - 1]) {
      matchedIndices.add(i - 1);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  const matchedCount = matchedIndices.size;
  const accuracyPercent = Math.round((matchedCount / m) * 100);
  const passed = accuracyPercent >= 80;

  // Map back to original display words smoothly
  const spokenSet = new Set(spokenNorm);
  const wordMatches = targetDisplayWords.map((word, idx) => {
    const cleanWord = word.toLowerCase().replace(/[.,!?;:'"()\-_/]/g, '');
    const matched = matchedIndices.has(idx) || spokenSet.has(cleanWord);
    return { word, matched };
  });

  return {
    accuracyPercent,
    passed,
    wordMatches,
  };
}
