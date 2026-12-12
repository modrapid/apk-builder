// Helpers that turn raw GitHub Actions job logs into a short, readable error summary.

const ANSI_RE = /\u001b\[[0-9;]*[A-Za-z]/g;
const TS_RE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/;

export function cleanLogLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((l) => l.replace(/\r$/, '').replace(ANSI_RE, '').replace(TS_RE, ''));
}

export function extractErrorSummary(raw: string, maxChars = 5000): string {
  const lines = cleanLogLines(raw);
  const picked: string[] = [];

  // 1) GitHub-annotated errors  (##[error]... / ::error::...)
  for (const l of lines) {
    if (l.startsWith('##[error]') || l.startsWith('::error::')) {
      picked.push(l.replace(/^##\[error\]|^::error::/, 'ERROR: '));
    }
  }

  // 2) Gradle's "What went wrong" block
  const wIdx = lines.map((l) => l.trim()).lastIndexOf('* What went wrong:');
  if (wIdx >= 0) {
    const block: string[] = [];
    for (let i = wIdx; i < Math.min(lines.length, wIdx + 14); i++) {
      if (i > wIdx && lines[i].trim().startsWith('* Try:')) break;
      block.push(lines[i]);
    }
    picked.push(...block);
  }

  // 3) Root cause (deepest "Caused by")
  const caused = lines.filter((l) => l.trim().startsWith('Caused by:'));
  if (caused.length > 0) picked.push(caused[caused.length - 1].trim());

  let text = Array.from(new Set(picked.filter((l) => l.trim() !== ''))).join('\n');

  // 4) Fallback: tail of the log
  if (!text) {
    text = lines.filter((l) => l.trim() !== '').slice(-40).join('\n');
  }
  return text.length > maxChars ? text.slice(0, maxChars) + '\n…' : text;
}

export function friendlyHint(text: string): string | undefined {
  const t = text;
  if (/Given final block not properly padded|Cannot recover key|UnrecoverableKeyException|not a private key/i.test(t)) {
    return 'Key Password ভুল। GitHub secret ANDROID_KEY_PASSWORD-এর মান অবশ্যই ANDROID_KEYSTORE_PASSWORD-এর মানের সমান হতে হবে।';
  }
  if (/keystore was tampered with|password was incorrect/i.test(t)) {
    return 'Keystore Password ভুল। ANDROID_KEYSTORE_PASSWORD secret যাচাই করুন।';
  }
  if (/signing secrets are missing/i.test(t)) {
    return 'Signing secret পাওয়া যায়নি। GitHub repo-র Settings → Secrets → Actions-এ ৪টি ANDROID_* secret আছে কিনা দেখুন।';
  }
  if (/Failed to decode ANDROID_KEYSTORE_BASE64/i.test(t)) {
    return 'ANDROID_KEYSTORE_BASE64 পুরোটা কপি হয়নি। আবার পুরো মানটা paste করুন (শুরুতে/শেষে স্পেস ছাড়া)।';
  }
  if (/remains UNSIGNED/i.test(t)) {
    return 'APK সাইন হয়নি। workflow-এর signing অংশ ঠিক আছে কিনা দেখুন।';
  }
  if (/AAB output requires/i.test(t)) {
    return 'AAB তৈরি করতে Build Type অবশ্যই "Signed Release" হতে হবে।';
  }
  if (/Could not resolve|Could not GET|Connection reset|timed out|Read timed out/i.test(t)) {
    return 'নেটওয়ার্ক/ডিপেন্ডেন্সি সমস্যা হতে পারে। কয়েক মিনিট পর আবার Build দিন।';
  }
  if (/Invalid Java Package ID/i.test(t)) {
    return 'Package ID-র ফরম্যাট ঠিক নয়। যেমন: com.example.myapp (ছোট হাতের অক্ষর)।';
  }
  return undefined;
}
