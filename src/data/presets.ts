import type {
  AccentId,
  BackdropTemplate,
  ColorAccentId,
  DeliveryStyleId,
  HookFormulaId,
  ReelPreset,
  StoryboardPreset,
  VoiceId,
} from '../types/studio';

export const ACCENT_OPTIONS: { id: AccentId; label: string; shortLabel: string }[] = [
  { id: 'chennai', label: 'Tamil Nadu (Chennai Natural)', shortLabel: 'Chennai Natural' },
  { id: 'south_warm', label: 'South Indian Warm (Conversational)', shortLabel: 'South Indian Warm' },
  { id: 'broadcast', label: 'Tamil Commercial Broadcast', shortLabel: 'Commercial Broadcast' },
];

export const VOICE_OPTIONS: { id: VoiceId; name: string; trait: string }[] = [
  { id: 'Puck', name: 'Puck', trait: 'Bright, upbeat, fast hook' },
  { id: 'Kore', name: 'Kore', trait: 'Warm, crisp, articulate' },
  { id: 'Zephyr', name: 'Zephyr', trait: 'Friendly, conversational, smooth' },
  { id: 'Fenrir', name: 'Fenrir', trait: 'Bold, punchy, confident' },
  { id: 'Charon', name: 'Charon', trait: 'Deep, steady, authoritative' },
];

export const DELIVERY_STYLE_OPTIONS: {
  id: DeliveryStyleId;
  label: string;
  prompt: string;
}[] = [
  {
    id: 'energetic',
    label: 'Energetic Reels Promo',
    prompt:
      'Upbeat, energetic social media reel narrator. Crisp articulation, quick hook, warm relatable middle, and confident call to action.',
  },
  {
    id: 'friendly',
    label: 'Friendly Conversational',
    prompt:
      'Relaxed, trustworthy Tamil creator sharing practical advice with a close friend. Natural pauses, gentle smile in voice, zero radio hype.',
  },
  {
    id: 'commercial',
    label: 'Crisp Commercial Ad',
    prompt:
      'Clean studio broadcast commercial announcer with polished Tamil diction, authoritative mid-range, sharp emphasis on benefits and offer.',
  },
  {
    id: 'fast_cut',
    label: 'Fast Problem-Solution Cut',
    prompt:
      'Punchy high-retention pacing tailored for rapid jump cuts. Slight suspense on the opening problem, brisk rhythm across numbered points.',
  },
];

export const HOOK_FORMULAS: { id: HookFormulaId; label: string }[] = [
  { id: 'curiosity', label: 'Curiosity Story Hook (0-3s Stop)' },
  { id: 'mistake', label: 'Mistake vs Truth (High Save)' },
  { id: 'zero_to_one', label: '0-to-1 Storytelling Arc' },
  { id: 'five_step', label: '5-Step Viral Framework' },
];

export const COLOR_ACCENT_STYLES: {
  id: ColorAccentId;
  label: string;
  primary: string;
  glow: string;
  badgeBg: string;
  badgeText: string;
  highlight: string;
}[] = [
  {
    id: 'violet',
    label: 'Violet Editorial Grid',
    primary: '#7C3AED',
    glow: 'rgba(124, 58, 237, 0.34)',
    badgeBg: '#7C3AED',
    badgeText: '#FFFFFF',
    highlight: '#FDE047',
  },
  {
    id: 'crimson',
    label: 'Crimson Dark Glow',
    primary: '#DC2626',
    glow: 'rgba(220, 38, 38, 0.36)',
    badgeBg: '#DC2626',
    badgeText: '#FFFFFF',
    highlight: '#FDE047',
  },
  {
    id: 'emerald',
    label: 'Emerald Signal Grid',
    primary: '#10B981',
    glow: 'rgba(16, 185, 129, 0.32)',
    badgeBg: '#059669',
    badgeText: '#FFFFFF',
    highlight: '#FDE047',
  },
  {
    id: 'cobalt',
    label: 'Cobalt Tech Grid',
    primary: '#2563EB',
    glow: 'rgba(37, 99, 235, 0.38)',
    badgeBg: '#2563EB',
    badgeText: '#FFFFFF',
    highlight: '#FACC15',
  },
  {
    id: 'techman',
    label: 'Techman Violet Pop',
    primary: '#9333EA',
    glow: 'rgba(147, 51, 234, 0.38)',
    badgeBg: '#9333EA',
    badgeText: '#FFFFFF',
    highlight: '#FDE047',
  },
];

export const COLOR_ACCENT_MAP = Object.fromEntries(
  COLOR_ACCENT_STYLES.map((style) => [style.id, style])
) as Record<ColorAccentId, (typeof COLOR_ACCENT_STYLES)[number]>;

export const BACKDROP_TEMPLATES: BackdropTemplate[] = [
  {
    id: 'studio-only',
    name: 'Studio Only',
    shortTag: 'Creator Spotlight',
    durationSec: 31,
    themeMode: 'dark',
    bgTop: '#061529',
    bgBottom: '#020814',
    accent: '#38BDF8',
    secondary: '#1D4ED8',
    gridColor: 'rgba(148, 163, 184, 0.11)',
    pattern: 'studio',
    headlineFont: 'sans',
    suggestedColorAccent: 'cobalt',
    posterLines: ['STUDIO FX'],
  },
  {
    id: 'brand-perception',
    name: 'Brand Perception (Cyan Grid)',
    shortTag: 'Dark Motion Cutout',
    durationLabel: '21s',
    durationSec: 21,
    themeMode: 'dark',
    bgTop: '#071B2E',
    bgBottom: '#030B14',
    accent: '#06B6D4',
    secondary: '#2563EB',
    gridColor: 'rgba(56, 189, 248, 0.16)',
    pattern: 'cyan-grid',
    headlineFont: 'display',
    suggestedColorAccent: 'cobalt',
    posterLines: ['BRAND', 'PRICE', 'IS JUST', 'PERCEPTION'],
  },
  {
    id: 'why-content-fails',
    name: 'Why Content Fails (Emerald)',
    shortTag: 'Dark Spotlight + Kinetic',
    durationLabel: '44s',
    durationSec: 44,
    themeMode: 'dark',
    bgTop: '#05241C',
    bgBottom: '#020B09',
    accent: '#10B981',
    secondary: '#34D399',
    gridColor: 'rgba(52, 211, 153, 0.13)',
    pattern: 'emerald-spotlight',
    headlineFont: 'display',
    suggestedColorAccent: 'emerald',
    posterLines: ['WHY', 'MOST', 'CONTENT', 'FAILS'],
  },
  {
    id: 'techman-creativity',
    name: 'Techman Creativity (Violet 1080p)',
    shortTag: 'Tamil + English Radar Rings',
    durationLabel: '30s',
    durationSec: 30,
    themeMode: 'light',
    bgTop: '#F5F3FF',
    bgBottom: '#EDE9FE',
    accent: '#7C3AED',
    secondary: '#A855F7',
    gridColor: 'rgba(124, 58, 237, 0.16)',
    pattern: 'violet-radar',
    headlineFont: 'display',
    suggestedColorAccent: 'techman',
    posterLines: ['உங்களுக்குள்', 'CREATIVITY'],
  },
  {
    id: 'editorial-selection',
    name: 'Editorial Selection Box (57s)',
    shortTag: 'Cursor + Dotted Grid',
    durationLabel: '57s',
    durationSec: 57,
    themeMode: 'light',
    bgTop: '#F4F4F5',
    bgBottom: '#E4E4E7',
    accent: '#2563EB',
    secondary: '#0F172A',
    gridColor: 'rgba(15, 23, 42, 0.14)',
    pattern: 'selection-box',
    headlineFont: 'editorial',
    suggestedColorAccent: 'cobalt',
    posterLines: ['DESIGN', 'FOCUS'],
  },
  {
    id: 'ideas-content-light',
    name: 'Ideas & Content Grid (Light)',
    shortTag: 'Mixed Sans + Light Grid',
    durationLabel: '20s',
    durationSec: 20,
    themeMode: 'light',
    bgTop: '#F8FAFC',
    bgBottom: '#E2E8F0',
    accent: '#E11D48',
    secondary: '#0F172A',
    gridColor: 'rgba(15, 23, 42, 0.08)',
    pattern: 'light-grid',
    headlineFont: 'editorial',
    suggestedColorAccent: 'crimson',
    posterLines: ['ideas and', 'content'],
  },
  {
    id: 'four-card-brand',
    name: '4-Card Brand Grid (Violet)',
    shortTag: 'Product Showcase Grid',
    durationLabel: '19s',
    durationSec: 19,
    themeMode: 'dark',
    bgTop: '#1E103A',
    bgBottom: '#0E071D',
    accent: '#A855F7',
    secondary: '#C084FC',
    gridColor: 'rgba(192, 132, 252, 0.15)',
    pattern: 'four-card',
    headlineFont: 'display',
    suggestedColorAccent: 'violet',
    posterLines: ['SOME', 'BRANDS'],
  },
  {
    id: 'neon-rim-cutout',
    name: 'Neon Rim Cutout (55s)',
    shortTag: 'B&W Crowd + Glow Rim',
    durationLabel: '55s',
    durationSec: 55,
    themeMode: 'dark',
    bgTop: '#111827',
    bgBottom: '#030712',
    accent: '#22D3EE',
    secondary: '#818CF8',
    gridColor: 'rgba(255, 255, 255, 0.09)',
    pattern: 'neon-rim',
    headlineFont: 'display',
    suggestedColorAccent: 'cobalt',
    posterLines: ['TALKS', 'ABOUT'],
  },
  {
    id: 'every-brand-starts',
    name: 'Every Brand Starts (Crimson)',
    shortTag: 'Dark Red Studio Glow',
    durationLabel: '50s',
    durationSec: 50,
    themeMode: 'dark',
    bgTop: '#450A0A',
    bgBottom: '#140305',
    accent: '#EF4444',
    secondary: '#FB7185',
    gridColor: 'rgba(248, 113, 113, 0.12)',
    pattern: 'crimson-glow',
    headlineFont: 'sans',
    suggestedColorAccent: 'crimson',
    posterLines: ['Every Brand', 'Starts Small'],
  },
  {
    id: 'orbital-minimal',
    name: 'Orbital Minimal (Green)',
    shortTag: 'Minimal Ring Motion',
    durationLabel: '26s',
    durationSec: 26,
    themeMode: 'dark',
    bgTop: '#06261F',
    bgBottom: '#041210',
    accent: '#34D399',
    secondary: '#6EE7B7',
    gridColor: 'rgba(110, 231, 183, 0.15)',
    pattern: 'orbital-green',
    headlineFont: 'sans',
    suggestedColorAccent: 'emerald',
    posterLines: ['ORBIT', 'SCALE'],
  },
  {
    id: 'six-questions',
    name: '6 Questions (Cobalt Striping)',
    shortTag: 'Deep Blue Condensed',
    durationLabel: '12s',
    durationSec: 12,
    themeMode: 'dark',
    bgTop: '#0F256E',
    bgBottom: '#071135',
    accent: '#60A5FA',
    secondary: '#3B82F6',
    gridColor: 'rgba(96, 165, 250, 0.17)',
    pattern: 'cobalt-stripes',
    headlineFont: 'display',
    suggestedColorAccent: 'cobalt',
    posterLines: ['6 FAST', 'QUESTIONS'],
  },
  {
    id: 'editorial-red-circle',
    name: 'Editorial Red Circle (15s)',
    shortTag: 'Serif + Hand-Drawn Ring',
    durationLabel: '15s',
    durationSec: 15,
    themeMode: 'light',
    bgTop: '#FAF8F5',
    bgBottom: '#EFECE6',
    accent: '#DC2626',
    secondary: '#18181B',
    gridColor: 'rgba(24, 24, 27, 0.07)',
    pattern: 'red-circle',
    headlineFont: 'editorial',
    suggestedColorAccent: 'crimson',
    posterLines: ['One Key', 'Principle'],
  },
  {
    id: 'arduino-robotics',
    name: 'Arduino Robotics Reel (1080p)',
    shortTag: 'Techman Mint Motion',
    durationLabel: '31s',
    durationSec: 31,
    themeMode: 'light',
    bgTop: '#D1FAE5',
    bgBottom: '#ECFDF5',
    accent: '#059669',
    secondary: '#0F172A',
    gridColor: 'rgba(5, 150, 105, 0.15)',
    pattern: 'mint-robotics',
    headlineFont: 'sans',
    suggestedColorAccent: 'emerald',
    posterLines: ['5 ARDUINO', 'PROJECTS'],
  },
];

export const REEL_PRESETS: ReelPreset[] = [
  {
    id: 'business-ideas',
    label: '5 Business Ideas (Tamil)',
    title: '5 Low-Investment Business Ideas in Tamil Nadu',
    topic: '5 low investment small business ideas in Tamil Nadu',
    accentStyle: 'cobalt',
    watermark: 'TECHMAN BUSINESS',
    ctaWord: 'IDEA',
    slides: [
      {
        id: 'biz-0',
        badge: '2026 STORY HOOK',
        startSec: 0,
        durationSec: 4.5,
        headline: '90% பேருக்கு இந்த Truth தெரியல!',
        statTag: '₹15K START',
        photoKey: 'startup-desk',
        subtitle: 'லட்சம் இல்லாம இன்னைக்கே start பண்ண 5 business ideas',
        voiceover:
          'தொண்ணூறு சதவீதம் பேருக்கு இந்த உண்மை தெரியல! கம்மி இன்வெஸ்ட்மென்ட்ல இன்னைக்கே ஆரம்பிக்க அஞ்சு பிசினஸ் ஐடியாஸ் இருக்கு!',
      },
      {
        id: 'biz-1',
        badge: '01',
        startSec: 4.5,
        durationSec: 4.5,
        headline: 'Cloud Kitchen',
        statTag: 'HIGH DEMAND',
        photoKey: 'cloud-kitchen',
        subtitle: 'கடை வாடகை இல்லாம வீட்டிலிருந்தே Swiggy & Zomato orders',
        voiceover:
          'ஐடியா ஒண்ணு. கிளவுட் கிச்சன். கடை வாடகை இல்லாம வீட்டிலிருந்தே ஆன்லைன் ஆர்டர் டெலிவரி பண்ணலாம்.',
      },
      {
        id: 'biz-2',
        badge: '02',
        startSec: 9,
        durationSec: 4.5,
        headline: 'Custom T-Shirts',
        statTag: '0 STOCK',
        photoKey: 'd2c-packaging',
        subtitle: 'Order வந்த பிறகு print பண்ணி அனுப்பும் Zero-Risk model',
        voiceover:
          'ஐடியா ரெண்டு. கஸ்டம் டீ-ஷர்ட்ஸ். பிரிண்ட் ஆன் டிமாண்ட்ல ஸ்டாக் இல்லாம ஜீரோ ரிஸ்க்ல விற்கலாம்.',
      },
      {
        id: 'biz-3',
        badge: '03',
        startSec: 13.5,
        durationSec: 4.5,
        headline: 'Cafe POS Setup',
        statTag: '3X RECURRING',
        photoKey: 'cafe-pos',
        subtitle: 'Local cafes & bakeries-க்கு fast billing setup service',
        voiceover:
          'ஐடியா மூணு. டிஜிட்டல் மெனு அண்ட் பி.ஓ.எஸ். கஃபேக்களுக்கு பில்லிங் செட்டப் பண்ணி ரெகுலர் வருமானம் எடுக்கலாம்.',
      },
      {
        id: 'biz-4',
        badge: '04',
        startSec: 18,
        durationSec: 4.5,
        headline: 'Reels Editing Agency',
        statTag: 'SKILL → CASH',
        photoKey: 'creator-rig',
        subtitle: 'Showrooms & local brands-க்கு high-retention promo reels',
        voiceover:
          'ஐடியா நாலு. ரீல்ஸ் எடிட்டிங் ஏஜென்சி. லோக்கல் பிராண்ட்ஸ்க்கு புரொமோ வீடியோஸ் எடிட் பண்ணி கொடுக்கலாம்.',
      },
      {
        id: 'biz-5',
        badge: '05',
        startSec: 22.5,
        durationSec: 4.5,
        headline: 'Smart D2C Packaging',
        statTag: '45% MARGIN',
        photoKey: 'growth-profit',
        subtitle: 'Unbranded products-ஐ premium brand-ஆ மாத்தி repeat sales',
        voiceover:
          'ஐடியா அஞ்சு. ஸ்மார்ட் பிராண்டிங். சின்ன பொருளைக் கூட பிரீமியம் பேக்கேஜிங்ல ஹை பிராஃபிட்டுக்கு விற்கலாம்.',
      },
      {
        id: 'biz-6',
        badge: 'DM ROADMAP',
        startSec: 27,
        durationSec: 4.0,
        headline: 'Make Your Brand Move',
        statTag: 'FREE PDF',
        photoKey: 'startup-desk',
        subtitle: 'Complete roadmap-க்கு கீழ IDEA-னு comment பண்ணுங்க',
        voiceover:
          'இப்பவே ஸ்டார்ட் பண்ணுங்க! ஃபுல் ரோட்மேப் வேணும்னா ஐடியா-னு கமெண்ட் பண்ணுங்க!',
      },
    ],
    captions: {
      ctaWord: 'IDEA',
      hookCta: `Business ஆரம்பிக்கணுமா? பெரிய investment தேவையில்ல — இந்த 5 practical ideas-ல இருந்து இன்னைக்கே start பண்ணலாம்:

01. Cloud Kitchen — வீட்டிலிருந்தே Swiggy & Zomato delivery
02. Custom T-Shirts — Print-on-demand, zero stock tension
03. Cafe POS Setup — Cafes & bakeries-க்கு billing setup service
04. Reels Editing Agency — Local brands-க்கு short promo videos
05. High-Margin Branding — Smart packaging மூலம் regular repeat profit

எந்த idea உங்களுக்கு பிடிச்சிருக்கு? Full 2026 startup roadmap DM-ல வேணும்னா கீழ "IDEA"-னு comment பண்ணுங்க!`,
      shortReel: `லட்சக்கணக்குல முதலீடு வேண்டாம் — ₹15K இருந்தாலே start பண்ணக்கூடிய 5 Tamil Nadu business ideas.

Save பண்ணி வச்சுக்கோங்க, full roadmap PDF DM-ல வேணும்னா கீழ "IDEA"-னு comment பண்ணுங்க!`,
      tamilStory: `நம்மல நிறைய பேர் "பெரிய பணம் இருந்தாதான் தொழில் தொடங்க முடியும்"னு காத்திருக்கோம். ஆனா இன்னைக்கு வெற்றிகரமா ஓடுற பல சின்ன பிராண்டுகள் வீட்டு சமையலறை, ஒரு லேப்டாப், இல்லனா சின்ன பேக்கேஜிங் ஐடியால இருந்துதான் ஆரம்பிச்சது.

இந்த 5 வழிகள்ல உங்களுக்கு செட் ஆகுற ஒன்றை இன்னைக்கே தேர்வு பண்ணுங்க. முழு வழிகாட்டி வேணும்னா "IDEA"னு கீழ கருத்து போடுங்க.`,
      pinnedComment:
        'Full roadmap & investment breakdown PDF link உங்களுக்கு DM-ல வரணும்னா "IDEA"-னு comment பண்ணுங்க!',
      hashtags:
        '#TamilBusiness #BusinessIdeasTamil #StartupTamilNadu #SmallBusinessTamil #ChennaiEntrepreneurs #TamilReels #SideHustleTamil #CloudKitchenIndia #EntrepreneurTamil #TamilCreators #DigitalBusinessTamil #BusinessTipsTamil',
    },
  },
  {
    id: 'cafe-pos',
    label: 'Cafe POS Promo (Tamil)',
    title: 'Smart Cafe POS & Billing System Promo',
    topic: 'How a busy Chennai cafe cut billing time in half with touch POS and QR menu',
    accentStyle: 'emerald',
    watermark: 'TECHMAN POS',
    ctaWord: 'DEMO',
    slides: [
      {
        id: 'pos-0',
        badge: 'CAFE OWNERS',
        startSec: 0,
        durationSec: 4.5,
        headline: 'Rush Hour-ல Billing Late ஆகுதா?',
        statTag: '3X FASTER',
        photoKey: 'cafe-pos',
        subtitle: 'Paper bills & missed orders-க்கு இன்னைக்கே full stop',
        voiceover:
          'ரஷ் ஹவர்ல உங்க கஃபே கவுண்டர்ல பில்லிங் லேட் ஆகுதா? பேப்பர் பில் டென்ஷனுக்கு இன்னைக்கே ஃபுல் ஸ்டாப் வைங்க!',
      },
      {
        id: 'pos-1',
        badge: '01',
        startSec: 4.5,
        durationSec: 4.5,
        headline: '3-Tap Touch Billing',
        statTag: '4 SEC BILL',
        photoKey: 'cafe-pos',
        subtitle: 'UPI, card & split bills ஒரே screen-ல instant print',
        voiceover:
          'மூணே டேப்ல பில் ரெடி! யூ.பி.ஐ, கார்டு, ஸ்பிளிட் பில் எல்லாமே ஒரே ஸ்கிரீன்ல நாலு செகண்ட்ல முடிஞ்சிரும்.',
      },
      {
        id: 'pos-2',
        badge: '02',
        startSec: 9,
        durationSec: 4.5,
        headline: 'Instant Kitchen KOT',
        statTag: '0 MISSED',
        photoKey: 'cloud-kitchen',
        subtitle: 'Order எடுத்த அடுத்த நொடி kitchen printer-க்கு direct token',
        voiceover:
          'ஆர்டர் எடுத்த அடுத்த நொடியே கிச்சன் பிரின்டருக்கு நேரடியா கே.ஓ.டி போகும். தவறான ஆர்டருக்கு வாய்ப்பே இல்ல.',
      },
      {
        id: 'pos-3',
        badge: '03',
        startSec: 13.5,
        durationSec: 4.5,
        headline: 'QR Table Digital Menu',
        statTag: '+22% AOV',
        photoKey: 'startup-desk',
        subtitle: 'Customers table-ல இருந்து scan பண்ணி நேரடியா order',
        voiceover:
          'டேபிள்ல இருக்குற க்யூ.ஆர் கோடை ஸ்கேன் பண்ணி கஸ்டமர்களே மெனு பார்த்து ஆர்டர் பண்ணலாம். சேல்ஸ் தானா உயரும்.',
      },
      {
        id: 'pos-4',
        badge: '04',
        startSec: 18,
        durationSec: 4.0,
        headline: 'Live Profit Dashboard',
        statTag: 'MOBILE APP',
        photoKey: 'growth-profit',
        subtitle: 'Daily sales, stock alerts & staff report phone-ல live',
        voiceover:
          'நீங்க கடையில இல்லனாலும் தினசரி சேல்ஸ், ஸ்டாக் அலர்ட் எல்லாத்தையும் போன்ல லைவ்வா பார்க்கலாம்.',
      },
      {
        id: 'pos-5',
        badge: 'FREE DEMO',
        startSec: 22,
        durationSec: 4.0,
        headline: 'Book a 10-Min Live Demo',
        statTag: 'SETUP 1 DAY',
        photoKey: 'd2c-packaging',
        subtitle: 'Free cafe demo-க்கு கீழ DEMO-னு comment பண்ணுங்க',
        voiceover:
          'உங்க கஃபேக்கு ஃப்ரீ லைவ் டெமோ வேணும்னா இப்பவே கீழ டெமோ-னு கமெண்ட் பண்ணுங்க!',
      },
    ],
    captions: {
      ctaWord: 'DEMO',
      hookCta: `Rush hour-ல billing delay ஆகி customers wait பண்றாங்களா? 1 நாள்ல உங்க cafe & bakery-ஐ smart counter-ஆ upgrade பண்ணுங்க:

01. 3-Tap Touch Billing — UPI & GST receipt 4 seconds-ல
02. Auto Kitchen KOT — Zero confusion between counter & chef
03. QR Table Menu — Faster re-orders & higher bill value
04. Live Mobile Reports — Daily cash, card & stock control

10-minute free live demo DM-ல book பண்ண கீழ "DEMO"-னு comment பண்ணுங்க!`,
      shortReel: `Slow billing = lost repeat orders. 4-second Touch POS + auto Kitchen KOT + QR Menu — built for Tamil Nadu cafes.

Free live demo-க்கு கீழ "DEMO"-னு comment பண்ணுங்க!`,
      tamilStory: `நல்ல சுவையான காபியும் உணவும் இருந்தும், மாலை நேர கூட்டத்துல பில்லிங் தாமதம் ஆனா கஸ்டமர்கள் திரும்ப வர தயங்குவாங்க. ஸ்மார்ட் பி.ஓ.எஸ் அமைப்பு உங்க ஊழியர்களின் வேலையை பாதியா குறைச்சு, கடையின் லாபத்தை துல்லியமா காட்டும்.

நேரடி டெமோ பார்க்க "DEMO"னு கீழ கமெண்ட் பண்ணுங்க.`,
      pinnedComment:
        'Free 10-minute cafe POS walkthrough & pricing brochure DM-ல பெற "DEMO"-னு comment பண்ணுங்க!',
      hashtags:
        '#CafeOwnersTamilNadu #RestaurantPOSTamil #ChennaiCafes #BakeryBusinessTamil #SmallBusinessTech #POSBillingIndia #TamilEntrepreneurs #CloudKitchenTamil #CoffeeShopIndia #RetailAutomation #TechmanPOS #MaduraiCafes',
    },
  },
];

const ARDUINO_CAPTIONS = {
  ctaWord: 'ROBOT',
  hookCta: `Robot கட்டணுமா? இந்த அஞ்சு beginner-friendly Arduino projects-ஓட ஆரம்பிங்க!

01. Line Follower — கருப்பு line-ஐ தானா follow பண்ணும்
02. Obstacle Avoider — தடையை பார்த்து தானா திரும்பும்
03. Bluetooth Car — Phone-ல இருந்து wireless control
04. Smart Dustbin — கிட்ட போனா தானா மூடி திறக்கும்
05. Home Automation — Phone-ல light, fan ON/OFF

Circuit diagram + source code + components list DM-ல வேணும்னா? Arduino-ல start பண்ணுங்க — கீழ "ROBOT"-னு comment பண்ணுங்க!`,
  shortReel: `Robotics ஆரம்பிக்கணுமா? College & school demo-க்கு perfect-ஆன 5 Arduino Uno projects — under ₹2,000 kit!

Circuit + code PDF DM-ல வேணும்னா கீழ "ROBOT"-னு comment பண்ணுங்க!`,
  tamilStory: `எலக்ட்ரானிக்ஸ் & ரோபோட்டிக்ஸ் கஷ்டம்னு நினைச்சு தள்ளிப்போடாதீங்க. ஒரே ஒரு Arduino Uno போர்டு வச்சு இந்த அஞ்சு ப்ராஜெக்ட்டையும் ஒரே வாரத்துல நீங்களே செய்ய முடியும்.

முழு கோட் மற்றும் வயரிங் படங்கள் வேணும்னா "ROBOT"னு கமெண்ட் பண்ணுங்க!`,
  pinnedComment:
    'Complete Arduino circuit diagram, source code & starter parts list DM-ல வேணும்னா "ROBOT"-னு comment பண்ணுங்க!',
  hashtags:
    '#ArduinoTamil #RoboticsTamil #EngineeringStudentsTN #TamilTech #DIYElectronicsIndia #TechmanRobotics #MiniProjectsTamil #IoTTamil #MakerIndia #STEMTamil',
};

export const STORYBOARD_PRESETS: StoryboardPreset[] = [
  {
    id: 'arduino-ta',
    tabLabel: 'Arduino Robotics (தமிழ் · 33s)',
    title: '5 Arduino Robotics Projects — Indian Tamil Voiceover',
    directorNote:
      "Each 'Project ஒண்ணு / ரெண்டு / மூணு' beat has a crisp 0.3s pause so video cuts match the voice. English robotics terms are written in Tamil script for authentic Tamil Nadu pronunciation.",
    formatLabel: 'Tamil / Tanglish Reel',
    ctaWord: 'ROBOT',
    scenes: [
      {
        id: 'ard-ta-1',
        label: 'Hook',
        durationSec: 4,
        text: 'ரோபோட் கட்டணுமா? இந்த அஞ்சு பிராஜெக்ட்ஸ்-ஓட ஆரம்பிங்க!',
        visualCue: 'Fast montage of Arduino Uno, jumper wires, and a rolling 2WD bot',
        vocalDirection: "Energetic Chennai Tamil hook; punchy emphasis on 'அஞ்சு பிராஜெக்ட்ஸ்'.",
      },
      {
        id: 'ard-ta-2',
        label: 'Project 1',
        durationSec: 5,
        text: 'பிராஜெக்ட் ஒண்ணு. லைன் ஃபாலோவர். கருப்பு லைன்-ஐ தானா ஃபாலோ பண்ணும்.',
        visualCue: 'Top-down shot of 2-wheel bot smoothly tracking a matte black tape curve',
        vocalDirection: "Crisp pause after 'ஒண்ணு.'; upbeat demo cadence.",
      },
      {
        id: 'ard-ta-3',
        label: 'Project 2',
        durationSec: 5,
        text: 'பிராஜெக்ட் ரெண்டு. ஆப்ஸ்டக்கிள் அவாய்டர். தடையை பார்த்து தானா திரும்பும்.',
        visualCue: 'Ultrasonic sensor bot stops before box, scans left-right, and pivots',
        vocalDirection: "Clear, intrigued tone; slight lift on 'தானா திரும்பும்'.",
      },
      {
        id: 'ard-ta-4',
        label: 'Project 3',
        durationSec: 5,
        text: 'பிராஜெக்ட் மூணு. புளூடூத் கார். ஃபோன்-ல இருந்து வயர்லெஸ் கண்ட்ரோல் பண்ணலாம்.',
        visualCue: 'Split frame showing smartphone joystick tap and RC chassis accelerating',
        vocalDirection: 'Modern, confident tempo.',
      },
      {
        id: 'ard-ta-5',
        label: 'Project 4',
        durationSec: 5,
        text: 'பிராஜெக்ட் நாலு. ஸ்மார்ட் டஸ்ட்பின். கிட்ட போனா தானா மூடி திறக்கும்.',
        visualCue: 'Close-up hand wave triggering servo motor to lift bin lid cleanly',
        vocalDirection: 'Playful, relatable everyday tone with crisp pause on snap.',
      },
      {
        id: 'ard-ta-6',
        label: 'Project 5',
        durationSec: 5,
        text: 'பிராஜெக்ட் அஞ்சு. ஹோம் ஆட்டோமேஷன். ஃபோன்-ல இருந்து லைட், ஃபேன் ஆன் ஆஃப் பண்ணலாம்.',
        visualCue: 'Relay module clicking while desk lamp and compact fan switch on via app',
        vocalDirection: 'Satisfying build-up pace leading toward closing payoff.',
      },
      {
        id: 'ard-ta-7',
        label: 'CTA',
        durationSec: 4,
        text: 'சர்க்யூட் டயக்ராம் அண்ட் கோட் வேணுமா? கீழ ரோபோட்-னு கமெண்ட் பண்ணுங்க!',
        visualCue: 'End card flashing animated ROBOT comment pill and Techman logo',
        vocalDirection: "Warm, assertive CTA; ring gently on 'ரோபோட்-னு'.",
      },
    ],
    captions: ARDUINO_CAPTIONS,
  },
  {
    id: 'arduino-tanglish',
    tabLabel: 'Arduino Robotics (Tanglish · 33s)',
    title: '5 Arduino Robotics Projects — Tanglish Reading Sheet',
    directorNote:
      'Romanized Tamil + English hybrid sheet designed for fast studio rehearsals, teleprompter reads, and bilingual editing timelines.',
    formatLabel: 'Tanglish Reel',
    ctaWord: 'ROBOT',
    scenes: [
      {
        id: 'ard-tg-1',
        label: 'Hook',
        durationSec: 4,
        text: 'Robot kattanu-maa? Indha anju beginner Arduino projects-oda aarambinga!',
        visualCue: 'Quick snap-zoom onto Arduino Uno kit laid out on mint desk',
        vocalDirection: 'Bright upward inflection on first question; tight 0.2s beat.',
      },
      {
        id: 'ard-tg-2',
        label: 'Project 1',
        durationSec: 5,
        text: 'Project onnu — Line Follower. Karuppu line-ai thaana follow pannum.',
        visualCue: 'Overhead tracking glide following black track corner',
        vocalDirection: 'Clean number hit with relaxed conversational flow.',
      },
      {
        id: 'ard-tg-3',
        label: 'Project 2',
        durationSec: 5,
        text: 'Project rendu — Obstacle Avoider. Thadaiyai paarthu thaana thirumbum.',
        visualCue: 'Low-angle shot as HC-SR04 eyes halt right before coffee mug',
        vocalDirection: 'Curious emphasis before "thaana thirumbum".',
      },
      {
        id: 'ard-tg-4',
        label: 'Project 3',
        durationSec: 5,
        text: 'Project moonu — Bluetooth Car. Phone-la irundhu wireless control pannalaam.',
        visualCue: 'Thumb steers Android controller while LED headlights flash',
        vocalDirection: 'Energetic tech-creator delivery.',
      },
      {
        id: 'ard-tg-5',
        label: 'Project 4',
        durationSec: 5,
        text: 'Project naalu — Smart Dustbin. Kitta ponaa thaana moodi thirakkum.',
        visualCue: 'Macro cut of servo arm swinging smoothly with whoosh SFX',
        vocalDirection: 'Warm, engaging smile on delivery.',
      },
      {
        id: 'ard-tg-6',
        label: 'Project 5',
        durationSec: 5,
        text: 'Project anju — Home Automation. Phone-la light, fan instant ON/OFF!',
        visualCue: 'Darkened room lights snapping bright via single phone tap',
        vocalDirection: 'Crisp staccato on "ON/OFF!".',
      },
      {
        id: 'ard-tg-7',
        label: 'CTA',
        durationSec: 4,
        text: 'Circuit diagram + source code venumaa? Keezha ROBOT-nu comment pannunga!',
        visualCue: 'Clean CTA frame pointing toward comment bar',
        vocalDirection: 'Strong, clear close; hold slight beat on ROBOT.',
      },
    ],
    captions: ARDUINO_CAPTIONS,
  },
  {
    id: 'cafe-ta',
    tabLabel: 'Cafe POS (தமிழ் · 26s)',
    title: 'Cafe & Bakery Touch POS — Indian Tamil Ad',
    directorNote:
      'Paced for high-converting Instagram ad placements targeting cafe, bakery, and juice shop owners across Chennai, Coimbatore, and Madurai.',
    formatLabel: 'Commercial Reel',
    ctaWord: 'DEMO',
    scenes: [
      {
        id: 'pos-ta-1',
        label: 'Hook',
        durationSec: 4,
        text: 'ரஷ் ஹவர்ல பில்லிங் லேட் ஆகி கஸ்டமர்ஸ் வெயிட் பண்றாங்களா?',
        visualCue: 'Busy evening coffee counter queue transitioning to sleek POS screen',
        vocalDirection: 'Empathetic, urgent opening question.',
      },
      {
        id: 'pos-ta-2',
        label: 'Speed',
        durationSec: 4,
        text: 'டெக்மேன் பி.ஓ.எஸ் மூலமா மூணே டேப்ல நாலு செகண்ட்ல பில் போடலாம்.',
        visualCue: 'Over-the-shoulder shot tapping latte, croissant, and UPI print',
        vocalDirection: 'Crisp, fast rhythm matching screen taps.',
      },
      {
        id: 'pos-ta-3',
        label: 'Kitchen KOT',
        durationSec: 5,
        text: 'கவுண்டர்ல ஆர்டர் எடுத்த உடனே கிச்சனுக்கு நேரடியா கே.ஓ.டி பிரிண்ட் ஆகும்.',
        visualCue: 'Thermal receipt sliding out next to espresso bar immediately',
        vocalDirection: 'Assured commercial clarity; stress "நேரடியா".',
      },
      {
        id: 'pos-ta-4',
        label: 'QR Menu',
        durationSec: 4,
        text: 'டேபிள் க்யூ.ஆர் மெனு வச்சு கஸ்டமர்களே ஈஸியா ஆர்டர் பண்ணலாம்.',
        visualCue: 'Customer scanning tabletop acrylic stand with mobile camera',
        vocalDirection: 'Warm, modern hospitality vibe.',
      },
      {
        id: 'pos-ta-5',
        label: 'Reports',
        durationSec: 5,
        text: 'தினசரி சேல்ஸ், யூ.பி.ஐ கலெக்ஷன், ஸ்டாக் எல்லாத்தையும் போன்ல லைவ்வா பாருங்க.',
        visualCue: 'Owner checking green revenue sparkline on smartphone',
        vocalDirection: 'Calm, confident founder reassurance.',
      },
      {
        id: 'pos-ta-6',
        label: 'CTA',
        durationSec: 4,
        text: 'ஃப்ரீ லைவ் டெமோ வேணுமா? இப்பவே கீழ டெமோ-னு கமெண்ட் பண்ணுங்க!',
        visualCue: 'Product lockup with animated DEMO comment callout',
        vocalDirection: 'Friendly, direct call to action.',
      },
    ],
    captions: REEL_PRESETS[1].captions,
  },
  {
    id: 'cafe-tanglish',
    tabLabel: 'Cafe POS (Tanglish · 26s)',
    title: 'Cafe & Bakery Touch POS — Tanglish Cut',
    directorNote:
      'Conversational Tanglish cut for founder-led talking-head reels and WhatsApp video follow-ups.',
    formatLabel: 'Tanglish Promo',
    ctaWord: 'DEMO',
    scenes: [
      {
        id: 'pos-tg-1',
        label: 'Hook',
        durationSec: 4,
        text: 'Evening rush-la billing late aagi customers return poraangalaa?',
        visualCue: 'Handheld counter intro zooming smoothly onto barista',
        vocalDirection: 'Relatable founder tone, crisp hook speed.',
      },
      {
        id: 'pos-tg-2',
        label: 'Billing',
        durationSec: 4,
        text: 'Three-tap touch POS-la just four seconds-la GST bill & UPI QR ready!',
        visualCue: 'Fast macro tapping touch screen + receipt tear',
        vocalDirection: 'Sharp emphasis on "four seconds".',
      },
      {
        id: 'pos-tg-3',
        label: 'KOT Sync',
        durationSec: 5,
        text: 'Order punch panna odane kitchen printer-ku direct KOT token poidum.',
        visualCue: 'Chef picking crisp KOT slip cleanly off rail',
        vocalDirection: 'Smooth flow highlighting zero confusion.',
      },
      {
        id: 'pos-tg-4',
        label: 'QR Menu',
        durationSec: 4,
        text: 'Table QR scan panni customers direct-aa reorder panna mudiyum.',
        visualCue: 'Phone menu screen tapping extra cold coffee',
        vocalDirection: 'Light, upbeat commercial energy.',
      },
      {
        id: 'pos-tg-5',
        label: 'Tracking',
        durationSec: 5,
        text: 'Neenga kadaiyila illanaalum daily sales & stock alerts phone-la live.',
        visualCue: 'Owner stepping outside glancing confidently at phone app',
        vocalDirection: 'Grounded, reassuring finish.',
      },
      {
        id: 'pos-tg-6',
        label: 'CTA',
        durationSec: 4,
        text: 'Ten-minute free demo venumaa? Keezha DEMO-nu comment pannunga!',
        visualCue: 'Clean white brand frame + CTA trigger reminder',
        vocalDirection: 'Confident, inviting closing note.',
      },
    ],
    captions: REEL_PRESETS[1].captions,
  },
  {
    id: 'pure-tamil-ad',
    tabLabel: 'Pure Tamil Ad (28s)',
    title: 'செந்தமிழ் வணிக விளம்பரம் — Brand Story Spot',
    directorNote:
      'Clean, resonant Tamil narration avoiding unnecessary English loanwords—ideal for heritage brands, artisan food makers, and festive launches.',
    formatLabel: 'Pure Tamil Spot',
    ctaWord: 'INFO',
    scenes: [
      {
        id: 'pure-1',
        label: 'தொடக்கம்',
        durationSec: 4,
        text: 'சிறிய கனவில் இருந்துதான் ஒவ்வொரு பெரிய அடையாளமும் பிறக்கிறது.',
        visualCue: 'Slow morning sunrise streaming across minimalist craft studio table',
        vocalDirection: 'Warm, resonant cinematic tone with generous breath.',
      },
      {
        id: 'pure-2',
        label: 'தரம்',
        durationSec: 5,
        text: 'தரமான தயாரிப்பும், நேர்மையான சேவையும் இருந்தால் போதும்.',
        visualCue: 'Hands wrapping folded cotton apparel carefully in kraft tissue',
        vocalDirection: 'Sincere, unhurried cadence; soften vowels slightly.',
      },
      {
        id: 'pure-3',
        label: 'முன்னேற்றம்',
        durationSec: 5,
        text: 'ஆனால் சரியான நேரத்தில் மக்களைச் சென்றடைவதுதான் உண்மையான வெற்றி.',
        visualCue: 'Smooth dolly tracking fresh delivery boxes stacked for dispatch',
        vocalDirection: 'Measured rise in warmth and momentum.',
      },
      {
        id: 'pure-4',
        label: 'தீர்வு',
        durationSec: 5,
        text: 'உங்கள் கதையைத் தெளிவான குரலிலும், அழகான காட்சியிலும் உலகிற்குச் சொல்லுங்கள்.',
        visualCue: 'Studio microphone beside glowing vertical kinetic typography display',
        vocalDirection: 'Crisp studio presence celebrating voice & craft.',
      },
      {
        id: 'pure-5',
        label: 'நம்பிக்கை',
        durationSec: 5,
        text: 'தமிழ்நாடு முழுவதும் உள்ள தொழில்முனைவோருடன் இணைந்து பயணிக்கிறோம்.',
        visualCue: 'Warm smile of entrepreneur reviewing daily growth chart',
        vocalDirection: 'Proud, grounded broadcast authority.',
      },
      {
        id: 'pure-6',
        label: 'அழைப்பு',
        durationSec: 4,
        text: 'இன்றே உங்கள் புதிய பயணத்தைத் தொடங்குங்கள். விவரங்களுக்கு INFO எனப் பதிவிடுங்கள்.',
        visualCue: 'Minimalist closing title slate with subtle fade',
        vocalDirection: 'Clear, gracious sign-off with final lingering pause.',
      },
    ],
    captions: {
      ctaWord: 'INFO',
      hookCta: `சிறிய கனவில் இருந்துதான் ஒவ்வொரு பெரிய அடையாளமும் பிறக்கிறது.

உங்கள் வணிகத்தின் கதையை அழகான தமிழ்க் குரலிலும், நவீன காணொளியிலும் மக்களிடம் சேர்க்க தயாரா?

முழு விவரங்கள் உங்கள் செய்திப்பெட்டியில் வர கீழே "INFO" எனப் பதிவிடுங்கள்.`,
      shortReel: `தரமான தயாரிப்புக்கு தனித்துவமான குரல் அவசியம். உங்கள் பிராண்டை அடுத்த கட்டத்திற்கு கொண்டு செல்ல "INFO" என கமெண்ட் பண்ணுங்க.`,
      tamilStory: `நம் ஊரில் உருவாகும் சிறந்த தயாரிப்புகள் உலகம் முழுவதும் பேசப்பட வேண்டும். சரியான காட்சியமைப்பும் இயல்பான தமிழ் உச்சரிப்பும் இருந்தால் ஒரு 30 வினாடி காணொளியே உங்கள் அடையாளத்தை மாற்றும்.`,
      pinnedComment: 'முழு விவரம் மற்றும் மாதிரித் தொகுப்பு பெற கீழே "INFO" எனக் கருத்து இடுங்கள்.',
      hashtags:
        '#TamilBrand #TamilAdvertising #MadeInTamilNadu #ChennaiFounders #TamilVoiceover #SenTamil #TamilBusinessStory #ArtisanIndia #CoimbatoreBusiness #TamilCreatives',
    },
  },
];

export const DEFAULT_MIXER_VIDEO_DURATION = 31.0;
