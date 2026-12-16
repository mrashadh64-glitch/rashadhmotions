import { STUDIO_MEDIA_ASSETS } from './data';
import type { AspectRatioOption, VisualMoodOption, VoiceLanguage } from './types';

export interface StudioTemplatePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  creationType: 'text' | 'image' | 'script';
  aspectRatio: AspectRatioOption;
  durationSec: number;
  mood: VisualMoodOption;
  language: VoiceLanguage;
  samplePrompt: string;
  sampleScript: string;
  thumbnailUrl: string;
}

export const STUDIO_TEMPLATES: StudioTemplatePreset[] = [
  {
    id: 'tpl-business-ads',
    name: 'Business Advertisements',
    category: 'Commercial',
    description: 'High-contrast product or service showcase built to highlight your offer and call to action.',
    creationType: 'text',
    aspectRatio: '16:9',
    durationSec: 10,
    mood: 'Dark Dramatic',
    language: 'english',
    samplePrompt:
      'Modern local business workspace with glowing product display, dramatic studio key lighting, smooth slow camera push in.',
    sampleScript:
      'Save hours every week with smart workflow automation. Clean setup, fast results. Message us today to get started.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
  },
  {
    id: 'tpl-educational',
    name: 'Educational Videos',
    category: 'Learning',
    description: 'Clear step-by-step explainer pacing with readable bottom captions for students and learners.',
    creationType: 'script',
    aspectRatio: '16:9',
    durationSec: 15,
    mood: 'Clean Editorial',
    language: 'tamil',
    samplePrompt:
      'Bright studio desk with clean notebook diagrams and warm editorial lighting focusing on clear visual teaching.',
    sampleScript:
      'இன்று AI video tools பயன்படுத்தி 5 நிமிடத்தில் ஒரு தெளிவான explainer video எப்படி செய்வது என்று பார்ப்போம்.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.avatarFemale,
  },
  {
    id: 'tpl-islamic',
    name: 'Islamic Videos',
    category: 'Community & Reflection',
    description: 'Calm, respectful pacing designed for authentic reminders, values, and community lessons.',
    creationType: 'script',
    aspectRatio: '9:16',
    durationSec: 15,
    mood: 'Warm Golden Hour',
    language: 'tamil',
    samplePrompt:
      'Peaceful golden-hour architectural courtyard with soft sunlight shadows and calm atmospheric framing.',
    sampleScript:
      'ஒவ்வொரு நாளையும் நன்றியுடனும் அமைதியுடனும் தொடங்குங்கள். சிறிய நல்ல செயல்களே பெரிய மாற்றத்தைக் கொண்டுவரும்.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
  },
  {
    id: 'tpl-cinematic',
    name: 'Cinematic Videos',
    category: 'Filmmaking',
    description: 'Widescreen letterbox framing with atmospheric rim glow and measured camera drift.',
    creationType: 'text',
    aspectRatio: '16:9',
    durationSec: 10,
    mood: 'Dark Dramatic',
    language: 'english',
    samplePrompt:
      'Wide dramatic film set bathed in subtle crimson rim lighting, slow volumetric haze, shallow depth of field.',
    sampleScript:
      'Every memorable scene begins with patience, shadow, and a single frame that refuses to be forgotten.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
  },
  {
    id: 'tpl-youtube-shorts',
    name: 'YouTube Shorts',
    category: 'Short-Form',
    description: 'Vertical 9:16 hook-first structure designed to hold viewer attention through the final second.',
    creationType: 'script',
    aspectRatio: '9:16',
    durationSec: 10,
    mood: 'Neon Electric',
    language: 'english',
    samplePrompt:
      'Crisp vertical close-up of creator desk setup with vibrant accent lights and energetic camera movement.',
    sampleScript:
      'Stop losing viewers in the first two seconds. Lead with one clear visual result before explaining how it works.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
  },
  {
    id: 'tpl-instagram-reels',
    name: 'Instagram Reels',
    category: 'Social Media',
    description: 'Mobile-first portrait framing tuned for Tamil, Sinhala, or English captions and quick DM CTAs.',
    creationType: 'script',
    aspectRatio: '9:16',
    durationSec: 10,
    mood: 'Dark Dramatic',
    language: 'tamil',
    samplePrompt:
      'Stylish vertical studio scene with modern lighting and bold clear typography placement.',
    sampleScript:
      'உங்கள் Instagram Reels view அதிகரிக்க வேண்டுமா? முதல் 2 நொடியில் ஒரு கேள்வி கேளுங்கள்.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.avatarMale,
  },
  {
    id: 'tpl-product-promo',
    name: 'Product Promotions',
    category: 'E-Commerce',
    description: 'Turn any product photograph into a smooth animated showcase ready for ads and social feeds.',
    creationType: 'image',
    aspectRatio: '1:1',
    durationSec: 8,
    mood: 'Dark Dramatic',
    language: 'english',
    samplePrompt:
      'Slow smooth zoom in toward product hero details with clean dark studio backdrop and edge contrast.',
    sampleScript:
      'Crafted for daily reliability. Order yours today with fast nationwide delivery.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
  },
  {
    id: 'tpl-motivational',
    name: 'Motivational Videos',
    category: 'Inspiration',
    description: 'Steady uplifting cadence pairing bold key lines with warm contrast and clear voiceover pacing.',
    creationType: 'script',
    aspectRatio: '9:16',
    durationSec: 12,
    mood: 'Warm Golden Hour',
    language: 'sinhala',
    samplePrompt:
      'Early morning golden light across a creative desk symbolizing focus, discipline, and steady progress.',
    sampleScript:
      'සාර්ථකත්වය ආරම්භ වන්නේ අද ඔබ ගන්නා කුඩා පියවරෙන්. දිගටම ඉදිරියට යන්න.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
  },
  {
    id: 'tpl-storytelling',
    name: 'Storytelling',
    category: 'Narrative',
    description: 'Scene-by-scene narrative flow built around a clear turning point and emotional takeaway.',
    creationType: 'script',
    aspectRatio: '16:9',
    durationSec: 15,
    mood: 'Moody Teal',
    language: 'english',
    samplePrompt:
      'Atmospheric evening workshop illuminated by warm desk lamp and cool teal window reflections.',
    sampleScript:
      'At midnight, when everyone else had closed their laptops, the final test light turned green.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.avatarMale,
  },
  {
    id: 'tpl-documentary',
    name: 'Documentary Videos',
    category: 'Deep Dive',
    description: 'Grounded editorial framing ideal for real-world case studies, profiles, and field reports.',
    creationType: 'text',
    aspectRatio: '16:9',
    durationSec: 15,
    mood: 'Clean Editorial',
    language: 'english',
    samplePrompt:
      'Authentic documentary framing of an engineering workspace with natural contrast and measured camera glide.',
    sampleScript:
      'Across regional towns, small creative teams are adopting new video tools to tell local stories globally.',
    thumbnailUrl: STUDIO_MEDIA_ASSETS.avatarFemale,
  },
];
