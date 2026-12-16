import {
  FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
  STYLE_PRESETS,
  extractFactCheckItems,
  containsEmoji as hasEmoji,
  isAssetSelectableForScene,
  sanitizeCtaKeyword,
  sanitizePlainText,
} from './rules';
import type {
  DirectorSfxType,
  MediaAssetMeta,
  MusicStyleId,
  ReelProject,
  SceneSfxCue,
  SceneTransitionType,
  ScriptLine,
  StylePresetId,
  TemplateId,
  WordRevealCue,
} from './types';

export type TechmanCourseId =
  | 'ai'
  | 'video-editing'
  | 'graphic-design'
  | 'web-development'
  | 'robotics'
  | 'pos-billing'
  | 'freelancing'
  | 'custom';

export interface DirectorWordReveal {
  word: string;
  reveal_sec: number;
  is_highlight: boolean;
}

export interface DirectorTextLine {
  text: string;
  highlight_word: string;
  reveal_sec: number;
  words: DirectorWordReveal[];
}

export interface DirectorSceneVisual {
  mode: 'asset' | 'typographic';
  asset_name: string | null;
  asset_id: string | null;
  layout: Extract<TemplateId, 'hook-list' | 'story-alt' | 'manual-vs-ai' | 'cta-card' | 'promo-poster'>;
  typographic_note: string;
  requested_asset: string | null;
  invert_surface: boolean;
}

export interface DirectorSfxEvent {
  time_sec: number;
  type: DirectorSfxType;
  cue: string;
}

export interface DirectorScene {
  id: string;
  index: number;
  role: 'hook' | 'content' | 'cta';
  title: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  transition_in: SceneTransitionType;
  lines: DirectorTextLine[];
  visual: DirectorSceneVisual;
  voiceover_line: string;
  voiceover_word_count: number;
  sfx: DirectorSfxEvent[];
}

export interface DirectorMissingAsset {
  scene_index: number;
  scene_role: 'hook' | 'content' | 'cta';
  needed: string;
  reason: string;
}

export interface DirectorReelPlan {
  brand: 'TECHMAN COLLEGE';
  course_area: TechmanCourseId;
  topic: string;
  format: {
    width: 1080;
    height: 1920;
    aspect_ratio: '9:16';
    fps: 25;
    duration_sec: number;
    safe_zone_px: {
      top: 150;
      bottom: 400;
    };
  };
  style: {
    preset_id: StylePresetId;
    reference_note: string;
    palette: {
      background: string;
      surface: string;
      text: string;
      muted: string;
      accent: string;
    };
    display_font: string;
    body_font: string;
    top_progress_bar: true;
    default_transition: Exclude<SceneTransitionType, 'none'>;
    text_animation: 'word-pop-blur-overshoot';
    brand_footer: 'TECHMAN COLLEGE';
  };
  scenes: DirectorScene[];
  voice_over: {
    language: 'ta-en';
    target_wps: 2.5;
    estimated_wps: number;
    total_words: number;
    synced_to_timings: boolean;
    lines: Array<{
      scene_index: number;
      start_sec: number;
      end_sec: number;
      text: string;
      word_count: number;
    }>;
  };
  audio_mix: {
    background_music_style: Exclude<MusicStyleId, 'none' | 'uploaded'>;
    music_volume_db: number;
    duck_under_voice_db: number;
    sfx_volume_db: number;
    voice_target_lufs: -15;
    peak_ceiling_db: -1.5;
  };
  caption: {
    hook_line: string;
    numbered_points: string[];
    comment_question: string;
    roadmap_cta_line: string;
    save_line: string;
    send_line: string;
    cta_keyword: string;
    hashtags: [string, string, string, string, string];
    full_text: string;
  };
  contains_realistic_ai_content: boolean;
  ai_label_reminder: string | null;
  available_assets_used: string[];
  missing_assets: DirectorMissingAsset[];
  rules_note: string;
}

export interface DirectorAvailableAsset {
  id: string;
  name: string;
  tag: MediaAssetMeta['tag'];
  kind: MediaAssetMeta['kind'];
}

export interface DirectorBuildInput {
  courseArea: TechmanCourseId;
  topic: string;
  stylePreset: StylePresetId;
  referenceNote?: string;
  transition: Exclude<SceneTransitionType, 'none'>;
  contentSceneCount: 3 | 4 | 5;
  ctaKeyword: string;
  availableAssets: DirectorAvailableAsset[];
  voiceStartTimings?: number[];
  containsRealisticAi: boolean;
  musicStyle?: Exclude<MusicStyleId, 'none' | 'uploaded'>;
}

export interface DirectorRuleCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export const TECHMAN_BRAND_NAME = 'TECHMAN COLLEGE' as const;
export const TECHMAN_SAFE_TOP_PX = 150 as const;
export const TECHMAN_SAFE_BOTTOM_PX = 400 as const;
export const TECHMAN_AI_LABEL_REMINDER =
  'Apply the Instagram AI info label before posting because this reel contains AI-generated people or realistic AI content.';

export const TECHMAN_DIRECTOR_RULES_NOTE =
  'Style reference only: never copy logos, characters, or third-party brand content. Plain Tamil with English technical terms, no emoji, real assets only, and zero invented facts, prices, numbers, or guaranteed outcomes.';

interface CourseBeatTemplate {
  title: string;
  line1: string;
  highlight1: string;
  line2: string;
  highlight2: string;
  voiceover: string;
  requestedAsset: string;
  preferredTags: Array<MediaAssetMeta['tag']>;
  assetKeywords: string[];
  layout: DirectorSceneVisual['layout'];
  pointSummary: string;
  hasImpact?: boolean;
}

interface CourseBlueprint {
  id: Exclude<TechmanCourseId, 'custom'>;
  label: string;
  defaultTopic: string;
  defaultKeyword: string;
  hookLine1: string;
  hookHighlight1: string;
  hookLine2: string;
  hookHighlight2: string;
  hookVoiceover: string;
  hookAssetNeed: string;
  beats: CourseBeatTemplate[];
  ctaLine1: (keyword: string) => string;
  ctaHighlight1: (keyword: string) => string;
  ctaLine2: string;
  ctaHighlight2: string;
  ctaVoiceover: (keyword: string) => string;
  commentQuestion: string;
  hashtags: [string, string, string, string, string];
}

export const TECHMAN_COURSES: CourseBlueprint[] = [
  {
    id: 'ai',
    label: 'AI',
    defaultTopic: 'AI Prompt தெளிவாக எழுதும் முறை',
    defaultKeyword: 'PROMPT',
    hookLine1: 'AI பதில் தெளிவாக',
    hookHighlight1: 'AI',
    hookLine2: 'வராமல் இருக்கிறதா?',
    hookHighlight2: 'இருக்கிறதா?',
    hookVoiceover: 'AI கொடுக்கும் பதில் சாதாரணமாக தோன்றுகிறதா, காரணம் உங்கள் Prompt தான்.',
    hookAssetNeed: 'Real classroom or laptop screen photo showing a clean Prompt workspace',
    beats: [
      {
        title: 'Role Clarity',
        line1: 'முதலில் தெளிவான Role',
        highlight1: 'Role',
        line2: 'அமைத்து தொடங்குங்கள்',
        highlight2: 'தொடங்குங்கள்',
        voiceover: 'ஒரே வரி கேள்விக்கு பதிலாக, AI எந்த வேலையை செய்ய வேண்டும் என்பதை சொல்லுங்கள்.',
        requestedAsset: 'Student typing structured instructions on laptop in class',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['ai', 'prompt', 'laptop', 'class', 'student'],
        layout: 'story-alt',
        pointSummary: 'Prompt தொடங்கும்போதே தெளிவான Role கொடுத்து ஆரம்பிக்கவும்.',
        hasImpact: true,
      },
      {
        title: 'Real Context',
        line1: 'உங்கள் Audience மற்றும்',
        highlight1: 'Audience',
        line2: 'Context சேர்த்து எழுதுங்கள்',
        highlight2: 'Context',
        voiceover: 'யார் பார்க்க போகிறார்கள், என்ன நோக்கம் என்பதை சேர்த்தால் பதில் பொருத்தமாக வரும்.',
        requestedAsset: 'Close-up of clean project brief notes on a desk',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['note', 'brief', 'desk', 'context'],
        layout: 'story-alt',
        pointSummary: 'Audience மற்றும் project Context சேர்த்தால் பதில் பயனுள்ளதாக மாறும்.',
      },
      {
        title: 'Output Format',
        line1: 'எந்த Output Format',
        highlight1: 'Format',
        line2: 'வேண்டும் என கேளுங்கள்',
        highlight2: 'கேளுங்கள்',
        voiceover: 'பட்டியல், Script, அல்லது Table என தேவையான வடிவத்தை நீங்களே குறிப்பிடுங்கள்.',
        requestedAsset: 'Clean screen recording clip of structured table output',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['screen', 'output', 'table', 'workflow'],
        layout: 'manual-vs-ai',
        pointSummary: 'List, Script, அல்லது Table என தெளிவான Output Format கேளுங்கள்.',
        hasImpact: true,
      },
      {
        title: 'Human Review',
        line1: 'எந்த தகவலையும் நீங்களே',
        highlight1: 'தகவலையும்',
        line2: 'சரிபார்த்து Edit செய்யுங்கள்',
        highlight2: 'Edit',
        voiceover: 'AI உருவாக்கும் draft ஐ அப்படியே பகிராமல், உண்மை மற்றும் தமிழ் நடையை சரிபாருங்கள்.',
        requestedAsset: 'Instructor reviewing a student draft together at lab desk',
        preferredTags: ['person-photo', 'avatar'],
        assetKeywords: ['mentor', 'review', 'edit', 'teacher'],
        layout: 'story-alt',
        pointSummary: 'இறுதியாக தமிழ் நடை மற்றும் தகவல்களை நீங்களே சரிபார்த்து Edit செய்யவும்.',
      },
      {
        title: 'Reusable Library',
        line1: 'வேலை செய்யும் Prompt',
        highlight1: 'Prompt',
        line2: 'தொகுப்பாக சேமித்து வையுங்கள்',
        highlight2: 'சேமித்து',
        voiceover: 'நன்றாக உதவும் Prompt களை ஒரு Folder இல் சேமித்தால் தினசரி வேலை எளிதாகும்.',
        requestedAsset: 'Organized student notebook or course project card',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['folder', 'library', 'template', 'guide'],
        layout: 'story-alt',
        pointSummary: 'நல்ல Prompt களை reusable தொகுப்பாக சேமித்து தினமும் பயன்படுத்துங்கள்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `முழு AI roadmap வேண்டும் என்றால் ${kw} என comment செய்து, save மற்றும் share பண்ணுங்க.`,
    commentQuestion: 'தினசரி வேலையில் எந்த task க்கு AI அதிகம் பயன்படுத்துகிறீர்கள்?',
    hashtags: ['#TechmanCollege', '#AITamil', '#PromptSkills', '#TamilStudents', '#LearnAITamil'],
  },
  {
    id: 'video-editing',
    label: 'Video Editing',
    defaultTopic: 'Reel Editing தெளிவாக தொடங்கும் முறை',
    defaultKeyword: 'EDIT',
    hookLine1: 'உங்கள் Reel முதல்',
    hookHighlight1: 'Reel',
    hookLine2: 'வினாடியிலேயே நிற்கிறதா?',
    hookHighlight2: 'நிற்கிறதா?',
    hookVoiceover: 'உங்கள் Reel பார்ப்பவர்கள் உடனே skip பண்ணுகிறார்களா, இந்த editing அமைப்பை பாருங்கள்.',
    hookAssetNeed: 'Real editing bay photo showing a vertical Reel timeline on screen',
    beats: [
      {
        title: 'Tight Opening Cut',
        line1: 'முதல் அமைதி பகுதியை',
        highlight1: 'அமைதி',
        line2: 'உடனே Trim செய்யுங்கள்',
        highlight2: 'Trim',
        voiceover: 'பேச்சு தொடங்கும் முன் உள்ள காலி வினாடியை நீக்கினால் Reel வேகமாக ஆரம்பிக்கும்.',
        requestedAsset: 'Clip of trimming the opening pause on an editing timeline',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['timeline', 'cut', 'edit', 'video', 'reel'],
        layout: 'story-alt',
        pointSummary: 'பேச்சுக்கு முன் உள்ள தேவையற்ற silence பகுதியை உடனே Trim செய்யவும்.',
        hasImpact: true,
      },
      {
        title: 'Clean Safe Zone',
        line1: 'Caption மற்றும் Title',
        highlight1: 'Caption',
        line2: 'Safe Zone இல் வையுங்கள்',
        highlight2: 'Safe',
        voiceover: 'மேலும் கீழும் Instagram icon மறைக்காத பகுதியில் பெரிய எழுத்துகளை அமைக்க வேண்டும்.',
        requestedAsset: 'Vertical frame screenshot highlighting readable Tamil caption placement',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['caption', 'safe', 'frame', 'mobile'],
        layout: 'story-alt',
        pointSummary: 'Instagram icon மறைக்காமல் Text மற்றும் Caption ஐ Safe Zone இல் வைக்கவும்.',
      },
      {
        title: 'Audio Balance',
        line1: 'Music சத்தம் குறைத்து',
        highlight1: 'Music',
        line2: 'Voice தெளிவாக்குங்கள்',
        highlight2: 'Voice',
        voiceover: 'பின்னணி இசையை Voice க்கு கீழே மென்மையாக வைத்தால் ஒவ்வொரு வார்த்தையும் புரியும்.',
        requestedAsset: 'Student editing with studio headphones at Techman lab',
        preferredTags: ['person-photo', 'avatar'],
        assetKeywords: ['audio', 'mic', 'headphone', 'sound'],
        layout: 'manual-vs-ai',
        pointSummary: 'பின்னணி Music அளவை குறைத்து Voice clarity ஐ முதன்மைப்படுத்தவும்.',
        hasImpact: true,
      },
      {
        title: 'Purposeful Transitions',
        line1: 'ஒவ்வொரு காட்சி மாற்றமும்',
        highlight1: 'மாற்றமும்',
        line2: 'சுத்தமாக இருக்கட்டும்',
        highlight2: 'சுத்தமாக',
        voiceover: 'அதிக effect சேர்க்காமல், ஒரே வகை whoosh அல்லது clean wipe பயன்படுத்துங்கள்.',
        requestedAsset: 'Short behind-the-scenes clip filming a smooth camera move',
        preferredTags: ['person-photo', 'background'],
        assetKeywords: ['camera', 'bts', 'shoot', 'transition'],
        layout: 'story-alt',
        pointSummary: 'அதிக effects தவிர்த்து ஒரே சீரான Transition மற்றும் SFX பயன்படுத்தவும்.',
      },
      {
        title: 'Export Review',
        line1: 'Upload முன் phone',
        highlight1: 'phone',
        line2: 'திரையில் சரிபாருங்கள்',
        highlight2: 'சரிபாருங்கள்',
        voiceover: 'வெளியிடும் முன் மொபைலில் sound இல்லாமலும் sound உடன் ஒருமுறை பாருங்கள்.',
        requestedAsset: 'Student checking vertical video preview on a smartphone',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['phone', 'export', 'preview', 'review'],
        layout: 'story-alt',
        pointSummary: 'Post செய்யும் முன் மொபைலில் sound மற்றும் subtitle சரிபார்த்து upload செய்யவும்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `முழு Video Editing roadmap பெற ${kw} என comment பண்ணி, save மற்றும் share செய்யுங்கள்.`,
    commentQuestion: 'Reel edit செய்யும்போது உங்களுக்கு அதிக நேரம் எடுக்கும் பகுதி எது?',
    hashtags: ['#TechmanCollege', '#VideoEditingTamil', '#TamilReelsTips', '#ContentEditing', '#LearnEditing'],
  },
  {
    id: 'graphic-design',
    label: 'Graphic Design',
    defaultTopic: 'Poster Design சுத்தமாக உருவாக்கும் முறை',
    defaultKeyword: 'DESIGN',
    hookLine1: 'உங்கள் Poster குழப்பமாக',
    hookHighlight1: 'Poster',
    hookLine2: 'தெரிகிறதா?',
    hookHighlight2: 'தெரிகிறதா?',
    hookVoiceover: 'நல்ல தகவல் இருந்தும் உங்கள் Poster சுத்தமாக தெரியவில்லையா, காரணம் Layout தான்.',
    hookAssetNeed: 'Real student graphic design poster layout on a studio monitor',
    beats: [
      {
        title: 'One Clear Headline',
        line1: 'முதலில் கண்ணில் படும்',
        highlight1: 'கண்ணில்',
        line2: 'ஒரே Headline வையுங்கள்',
        highlight2: 'Headline',
        voiceover: 'எல்லா வரியையும் பெரிதாக்காமல், முக்கிய தலைப்புக்கு மட்டும் அதிக அளவு கொடுங்கள்.',
        requestedAsset: 'Real course poster showcase approved for student portfolio',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['poster', 'design', 'headline', 'type'],
        layout: 'story-alt',
        pointSummary: 'பார்ப்பவர் முதலில் படிக்கும்படி ஒரே வலுவான Headline அமைக்கவும்.',
        hasImpact: true,
      },
      {
        title: 'Breathing Space',
        line1: 'எழுத்துகளை சுற்றி போதிய',
        highlight1: 'எழுத்துகளை',
        line2: 'Margin மற்றும் Space வையுங்கள்',
        highlight2: 'Space',
        voiceover: 'எல்லா மூலையையும் நிரப்பாமல் இடைவெளி விட்டால் design உடனே தரமாக மாறும்.',
        requestedAsset: 'Before-and-after grid layout guide on designer screen',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['grid', 'margin', 'space', 'layout'],
        layout: 'manual-vs-ai',
        pointSummary: 'மூலைகளை நிரப்பாமல் சுத்தமான Margin மற்றும் White Space கொடுக்கவும்.',
      },
      {
        title: 'Focused Palette',
        line1: 'அதிக நிறங்களை தவிர்த்து',
        highlight1: 'நிறங்களை',
        line2: 'ஒரே Brand Palette பயன்படுத்துங்கள்',
        highlight2: 'Palette',
        voiceover: 'பின்னணி, எழுத்து, highlight என குறைந்த நிறங்களை சீராக வைத்தால் படிக்க எளிதாக இருக்கும்.',
        requestedAsset: 'Color swatch board or brand palette displayed on laptop',
        preferredTags: ['poster', 'logo'],
        assetKeywords: ['color', 'palette', 'brand', 'swatch'],
        layout: 'story-alt',
        pointSummary: 'பின்னணி, உரை, accent ஆகியவற்றுக்கு சீரான Brand Palette தேர்ந்தெடுக்கவும்.',
        hasImpact: true,
      },
      {
        title: 'Readable Fonts',
        line1: 'தமிழ் மற்றும் English',
        highlight1: 'தமிழ்',
        line2: 'Font இணைப்பை கவனியுங்கள்',
        highlight2: 'Font',
        voiceover: 'தலைப்புக்கும் துணை வரிக்கும் தெளிவாக படிக்கும் Font ஜோடியை மட்டும் பயன்படுத்துங்கள்.',
        requestedAsset: 'Typography desk photo in Techman graphic design class',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['font', 'typography', 'tamil', 'class'],
        layout: 'story-alt',
        pointSummary: 'மொபைலிலும் தெளிவாக படிக்கும் தமிழ் மற்றும் English Font இணைப்பை பயன்படுத்தவும்.',
      },
      {
        title: 'Real Alignment',
        line1: 'Logo மற்றும் Contact',
        highlight1: 'Logo',
        line2: 'ஒரே நேர்கோட்டில் வையுங்கள்',
        highlight2: 'நேர்கோட்டில்',
        voiceover: 'கீழே உள்ள brand பெயரும் விவரங்களும் ஒரே alignment இல் இருந்தால் நம்பிக்கை கூடும்.',
        requestedAsset: 'Printed brochure or brand card created by Techman students',
        preferredTags: ['logo', 'poster'],
        assetKeywords: ['logo', 'card', 'print', 'alignment'],
        layout: 'story-alt',
        pointSummary: 'Logo மற்றும் கீழ் தகவல்களை ஒரே Grid நேர்கோட்டில் சீரமைக்கவும்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `Graphic Design roadmap வேண்டும் என்றால் ${kw} என comment பண்ணி, save மற்றும் share பண்ணுங்க.`,
    commentQuestion: 'Poster செய்யும்போது Font தேர்வா அல்லது Color தேர்வா உங்களுக்கு கடினம்?',
    hashtags: ['#TechmanCollege', '#GraphicDesignTamil', '#PosterDesign', '#DesignBasics', '#TamilCreators'],
  },
  {
    id: 'web-development',
    label: 'Web Development',
    defaultTopic: 'Business Website உருவாக்கும் படிகள்',
    defaultKeyword: 'WEB',
    hookLine1: 'உங்கள் சொந்த Website',
    hookHighlight1: 'Website',
    hookLine2: 'எப்படி தொடங்குவது?',
    hookHighlight2: 'தொடங்குவது?',
    hookVoiceover: 'புதிதாக Website கற்க வேண்டுமா, குழப்பாமல் இந்த எளிய வரிசையில் தொடங்குங்கள்.',
    hookAssetNeed: 'Real lab photo of a student coding a responsive Website on a laptop',
    beats: [
      {
        title: 'Page Structure',
        line1: 'முதலில் காகிதத்தில் Page',
        highlight1: 'Page',
        line2: 'Structure வரைந்து கொள்ளுங்கள்',
        highlight2: 'Structure',
        voiceover: 'நேராக code எழுதுவதற்கு முன், Home, About, Contact அமைப்பை தெளிவாக திட்டமிடுங்கள்.',
        requestedAsset: 'Hand-drawn website wireframe sketch on a notebook',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['wireframe', 'sketch', 'plan', 'web'],
        layout: 'story-alt',
        pointSummary: 'Code தொடங்கும் முன் Page Structure மற்றும் section களை வரைந்து திட்டமிடவும்.',
        hasImpact: true,
      },
      {
        title: 'HTML & CSS Base',
        line1: 'HTML மற்றும் CSS',
        highlight1: 'HTML',
        line2: 'அடிப்படையை உறுதியாக்குங்கள்',
        highlight2: 'CSS',
        voiceover: 'Layout, spacing, மற்றும் font தெளிவாக அமைத்தால் எந்த பெரிய Framework உம் புரியும்.',
        requestedAsset: 'Clean laptop screen displaying HTML and CSS layout code',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['html', 'css', 'code', 'laptop'],
        layout: 'story-alt',
        pointSummary: 'HTML மற்றும் CSS layout அடிப்படையை தெளிவாக பயிற்சி செய்யவும்.',
      },
      {
        title: 'Mobile First',
        line1: 'Mobile திரையில் சுத்தமாக',
        highlight1: 'Mobile',
        line2: 'தெரிகிறதா என பாருங்கள்',
        highlight2: 'பாருங்கள்',
        voiceover: 'அதிக வாடிக்கையாளர்கள் phone வழியாக வருவதால், Responsive design மிக முக்கியம்.',
        requestedAsset: 'Real photo of a responsive student Website tested on a phone',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['mobile', 'responsive', 'phone', 'site'],
        layout: 'manual-vs-ai',
        pointSummary: 'எல்லா பக்கங்களும் Mobile திரையில் பிழையின்றி இயங்கும்படி test செய்யவும்.',
        hasImpact: true,
      },
      {
        title: 'JavaScript Logic',
        line1: 'Form மற்றும் Button',
        highlight1: 'Button',
        line2: 'JavaScript மூலம் இயக்குங்கள்',
        highlight2: 'JavaScript',
        voiceover: 'Menu, inquiry form, மற்றும் interactive பகுதிகள் சீராக வேலை செய்ய JavaScript உதவும்.',
        requestedAsset: 'Student debugging interactive form code with mentor support',
        preferredTags: ['person-photo', 'avatar'],
        assetKeywords: ['js', 'javascript', 'mentor', 'coding'],
        layout: 'story-alt',
        pointSummary: 'JavaScript கொண்டு Form, Menu, interactive செயல்களை இணைக்கவும்.',
      },
      {
        title: 'Live Portfolio',
        line1: 'செய்த Project ஐ live',
        highlight1: 'Project',
        line2: 'Link ஆக பகிருங்கள்',
        highlight2: 'Link',
        voiceover: 'உங்கள் Website ஐ இணையத்தில் publish செய்து வைத்தால் திறமையை நேரில் காட்டலாம்.',
        requestedAsset: 'Deployed student portfolio homepage shown in browser',
        preferredTags: ['poster', 'logo'],
        assetKeywords: ['portfolio', 'deploy', 'live', 'browser'],
        layout: 'story-alt',
        pointSummary: 'நீங்கள் உருவாக்கிய real Project ஐ live Link ஆக portfolio வில் சேர்க்கவும்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `முழு Web Development roadmap வேண்டும் என்றால் ${kw} என comment செய்து, save மற்றும் share பண்ணுங்க.`,
    commentQuestion: 'முதலில் எந்த மாதிரி Website உருவாக்க விரும்புகிறீர்கள் — Portfolio வா அல்லது Business site ஆ?',
    hashtags: ['#TechmanCollege', '#WebDevTamil', '#LearnCodingTamil', '#WebsiteSkills', '#TamilTech'],
  },
  {
    id: 'robotics',
    label: 'Robotics',
    defaultTopic: 'Robotics Project கற்கும் அடிப்படை வழி',
    defaultKeyword: 'ROBOT',
    hookLine1: 'Robotics கற்க பெரிய',
    hookHighlight1: 'Robotics',
    hookLine2: 'ஆய்வகம் தேவையா?',
    hookHighlight2: 'தேவையா?',
    hookVoiceover: 'Robotics கடினமான துறை என நினைக்கிறீர்களா, அடிப்படை கட்டமைப்பு மிக எளிமையானது.',
    hookAssetNeed: 'Real Techman College robotics kit and microcontroller board photo',
    beats: [
      {
        title: 'Core Electronics',
        line1: 'Circuit மற்றும் Power',
        highlight1: 'Circuit',
        line2: 'அடிப்படையை புரிந்துகொள்ளுங்கள்',
        highlight2: 'Power',
        voiceover: 'எளிய breadboard இணைப்புகள் மூலம் மின்சார ஓட்டத்தை பாதுகாப்பாக கற்றுக்கொள்ளலாம்.',
        requestedAsset: 'Close-up photo of student breadboard wiring in lab',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['circuit', 'breadboard', 'wire', 'electronics'],
        layout: 'story-alt',
        pointSummary: 'Breadboard மற்றும் பாதுகாப்பான Circuit இணைப்பில் இருந்து ஆரம்பிக்கவும்.',
        hasImpact: true,
      },
      {
        title: 'Sensors & Input',
        line1: 'Sensor மூலம் சூழலை',
        highlight1: 'Sensor',
        line2: 'அறிய கற்றுக்கொடுங்கள்',
        highlight2: 'அறிய',
        voiceover: 'ஒளி, தூரம், அல்லது இயக்கம் போன்ற தகவல்களை Sensor கட்டுப்பாட்டு board க்கு அனுப்பும்.',
        requestedAsset: 'Real photo of ultrasonic or IR sensor mounted on kit',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['sensor', 'ultrasonic', 'robot', 'kit'],
        layout: 'story-alt',
        pointSummary: 'ஒளி, தூரம் போன்ற உள்ளீடுகளை வாசிக்க Sensor இணைப்பை பழகவும்.',
      },
      {
        title: 'Microcontroller Code',
        line1: 'சிறிய Logic Code',
        highlight1: 'Logic',
        line2: 'எழுதி முடிவு எடுங்கள்',
        highlight2: 'முடிவு',
        voiceover: 'தடை வந்தால் நிற்க வேண்டும் என்ற எளிய விதியை Code ஆக எழுதி upload செய்யுங்கள்.',
        requestedAsset: 'Student uploading microcontroller code via USB laptop link',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['arduino', 'code', 'microcontroller', 'laptop'],
        layout: 'manual-vs-ai',
        pointSummary: 'Sensor தகவலுக்கு ஏற்ப இயங்கும் தெளிவான Logic Code எழுதவும்.',
        hasImpact: true,
      },
      {
        title: 'Motors & Motion',
        line1: 'Motor இணைத்து நேரில்',
        highlight1: 'Motor',
        line2: 'இயக்கத்தை பாருங்கள்',
        highlight2: 'இயக்கத்தை',
        voiceover: 'Motor மற்றும் சக்கரங்கள் உங்கள் code படி நகரும்போது கற்றல் முழுமையாகும்.',
        requestedAsset: 'Short real lab video clip of a student robot moving on a table',
        preferredTags: ['person-photo', 'background'],
        assetKeywords: ['motor', 'wheel', 'chassis', 'move'],
        layout: 'story-alt',
        pointSummary: 'Motor driver இணைத்து உங்கள் code இயக்கத்தை நேரில் test செய்யவும்.',
      },
      {
        title: 'Hands-on Prototype',
        line1: 'அன்றாட பிரச்சனைக்கு ஒரு',
        highlight1: 'பிரச்சனைக்கு',
        line2: 'Prototype உருவாக்குங்கள்',
        highlight2: 'Prototype',
        voiceover: 'சிறிய real-world project செய்து சோதித்தால் நேர்காணலிலும் திறமையை காட்டலாம்.',
        requestedAsset: 'Completed student robotics demo table at Techman College',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['demo', 'prototype', 'project', 'lab'],
        layout: 'story-alt',
        pointSummary: 'நடைமுறை பிரச்சனையை தீர்க்கும் சிறிய Prototype உருவாக்கி காட்சிப்படுத்தவும்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `Robotics கற்றல் roadmap பெற ${kw} என comment பண்ணி, save மற்றும் share செய்யுங்கள்.`,
    commentQuestion: 'நீங்கள் முதலில் உருவாக்க விரும்பும் Robotics project எது?',
    hashtags: ['#TechmanCollege', '#RoboticsTamil', '#ElectronicsLab', '#STEMTamil', '#StudentProjects'],
  },
  {
    id: 'pos-billing',
    label: 'POS Billing',
    defaultTopic: 'கடைக்கு POS Billing ஏன் முக்கியம்',
    defaultKeyword: 'POS',
    hookLine1: 'இன்னும் நோட்டில் Bill',
    hookHighlight1: 'Bill',
    hookLine2: 'எழுதி கணக்கிடுகிறீர்களா?',
    hookHighlight2: 'கணக்கிடுகிறீர்களா?',
    hookVoiceover: 'கடையில் கூட்ட நேரத்தில் கையால் Bill எழுதி குழப்பம் வருகிறதா, POS Billing உதவும்.',
    hookAssetNeed: 'Real photo of a clean retail counter using a POS billing screen',
    beats: [
      {
        title: 'Faster Checkout',
        line1: 'Barcode மூலம் விரைவாக',
        highlight1: 'Barcode',
        line2: 'Receipt வழங்க முடியும்',
        highlight2: 'Receipt',
        voiceover: 'பொருளை scan செய்தவுடன் விலை தானாக சேர்ந்து சுத்தமான receipt உடனே வரும்.',
        requestedAsset: 'Photo of barcode scanner and thermal receipt printer on counter',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['pos', 'barcode', 'bill', 'receipt', 'counter'],
        layout: 'manual-vs-ai',
        pointSummary: 'Barcode scan மூலம் கூட்ட நேரத்திலும் பிழையின்றி Receipt வழங்கலாம்.',
        hasImpact: true,
      },
      {
        title: 'Live Stock View',
        line1: 'மீதமுள்ள Stock அளவை',
        highlight1: 'Stock',
        line2: 'உடனுக்குடன் பார்க்கலாம்',
        highlight2: 'பார்க்கலாம்',
        voiceover: 'ஒவ்வொரு விற்பனையிலும் Stock தானாக குறைவதால், எந்த பொருள் தீரப்போகிறது என தெரியும்.',
        requestedAsset: 'Clean screen photo of an inventory stock list dashboard',
        preferredTags: ['poster', 'background'],
        assetKeywords: ['stock', 'inventory', 'screen', 'dashboard'],
        layout: 'story-alt',
        pointSummary: 'விற்பனைக்கு ஏற்ப Stock அளவை உடனுக்குடன் கண்காணிக்க முடியும்.',
      },
      {
        title: 'Daily Closing',
        line1: 'நாள் முடிவு கணக்கை',
        highlight1: 'கணக்கை',
        line2: 'ஒரே திரையில் சரிபாருங்கள்',
        highlight2: 'திரையில்',
        voiceover: 'Cash, card, UPI என அன்றைய மொத்த விற்பனை அறிக்கை உடனே தயாராக இருக்கும்.',
        requestedAsset: 'Student practicing daily sales report view in POS class',
        preferredTags: ['person-photo', 'poster'],
        assetKeywords: ['report', 'sales', 'closing', 'upi'],
        layout: 'story-alt',
        pointSummary: 'Cash, Card, UPI விற்பனைகளை ஒரே daily closing அறிக்கையில் சரிபார்க்கலாம்.',
        hasImpact: true,
      },
      {
        title: 'Return & Records',
        line1: 'பழைய Invoice விவரத்தை',
        highlight1: 'Invoice',
        line2: 'தேடி எடுப்பது எளிது',
        highlight2: 'எளிது',
        voiceover: 'பழைய நோட்டு பக்கங்களை திருப்பாமல், bill எண் மூலம் பதிவுகளை உடனே காணலாம்.',
        requestedAsset: 'Instructor explaining invoice search module to trainees',
        preferredTags: ['person-photo', 'avatar'],
        assetKeywords: ['invoice', 'search', 'record', 'trainer'],
        layout: 'story-alt',
        pointSummary: 'பழைய Invoice மற்றும் return பதிவுகளை bill எண் கொண்டு எளிதாக தேடலாம்.',
      },
      {
        title: 'Job & Shop Skill',
        line1: 'கடை உரிமையாளர் மற்றும்',
        highlight1: 'உரிமையாளர்',
        line2: 'Staff இருவருக்கும் பயன்',
        highlight2: 'Staff',
        voiceover: 'POS Billing பயிற்சி இருந்தால் சொந்த கடையையும் நடத்தலாம், அலுவலக பணியிலும் உதவும்.',
        requestedAsset: 'Techman College classroom session demonstrating billing software',
        preferredTags: ['person-photo', 'logo'],
        assetKeywords: ['staff', 'shop', 'class', 'techman'],
        layout: 'story-alt',
        pointSummary: 'சொந்த கடை நிர்வாகத்திற்கும் billing பணி வாய்ப்புக்கும் பயன்படும் திறன்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `POS Billing பயிற்சி roadmap வேண்டும் என்றால் ${kw} என comment செய்து, save மற்றும் share பண்ணுங்க.`,
    commentQuestion: 'உங்கள் கடையில் இப்போது Manual bill ஆ அல்லது POS billing software ஆ பயன்படுத்துகிறீர்கள்?',
    hashtags: ['#TechmanCollege', '#POSBilling', '#TamilBusinessTips', '#RetailSkills', '#BillingSoftware'],
  },
  {
    id: 'freelancing',
    label: 'Freelancing',
    defaultTopic: 'முதல் Freelance Client தேடும் வழி',
    defaultKeyword: 'CLIENT',
    hookLine1: 'திறமை இருந்தும் Client',
    hookHighlight1: 'Client',
    hookLine2: 'கிடைக்காமல் இருக்கிறதா?',
    hookHighlight2: 'இருக்கிறதா?',
    hookVoiceover: 'நல்ல திறமை இருந்தும் முதல் Freelance Client வரவில்லையா, இந்த அடிப்படை படிகளை பாருங்கள்.',
    hookAssetNeed: 'Real photo of a freelancer presenting a project portfolio on laptop',
    beats: [
      {
        title: 'Single Skill Offer',
        line1: 'எல்லாம் செய்கிறேன் என்று',
        highlight1: 'எல்லாம்',
        line2: 'சொல்லாமல் ஒரு சேவை தேர்ந்தெடுங்கள்',
        highlight2: 'சேவை',
        voiceover: 'Reel editing, poster design, அல்லது website என தெளிவான ஒரு சேவையுடன் ஆரம்பிக்கவும்.',
        requestedAsset: 'Clean typographic service checklist card on student desk',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['service', 'offer', 'skill', 'freelance'],
        layout: 'story-alt',
        pointSummary: 'பல சேவைகளை கலக்காமல் ஒரே தெளிவான core சேவையுடன் தொடங்குங்கள்.',
        hasImpact: true,
      },
      {
        title: 'Proof Samples',
        line1: 'நேரில் காட்டும் Sample',
        highlight1: 'Sample',
        line2: 'Portfolio தயாராக வையுங்கள்',
        highlight2: 'Portfolio',
        voiceover: 'முன் client இல்லாவிட்டாலும், நீங்கள் செய்த உண்மையான practice project களை காட்டுங்கள்.',
        requestedAsset: 'Student portfolio folder open on laptop displaying real work',
        preferredTags: ['poster', 'person-photo'],
        assetKeywords: ['portfolio', 'sample', 'work', 'laptop'],
        layout: 'story-alt',
        pointSummary: 'உங்கள் உண்மையான practice project களை தெளிவான Portfolio வில் தொகுத்து வையுங்கள்.',
      },
      {
        title: 'Clear Outreach',
        line1: 'வணிகத்தின் தேவையை பார்த்து',
        highlight1: 'தேவையை',
        line2: 'சுருக்கமான Message அனுப்புங்கள்',
        highlight2: 'Message',
        voiceover: 'Copy-paste செய்தி அனுப்பாமல், அந்த கடைக்கு எப்படி உதவலாம் என்பதை எளிமையாக எழுதுங்கள்.',
        requestedAsset: 'Photo of drafting a polite client email on a notebook/laptop',
        preferredTags: ['person-photo', 'background'],
        assetKeywords: ['message', 'email', 'outreach', 'client'],
        layout: 'manual-vs-ai',
        pointSummary: 'பொது copy-paste தவிர்த்து ஒவ்வொரு வணிகத்திற்கும் தனிப்பட்ட message அனுப்பவும்.',
        hasImpact: true,
      },
      {
        title: 'Scope & Delivery',
        line1: 'வேலை விவரமும் நேரமும்',
        highlight1: 'வேலை',
        line2: 'முன்னதாகவே உறுதி செய்யுங்கள்',
        highlight2: 'உறுதி',
        voiceover: 'என்ன deliver செய்வீர்கள், எப்போது முடிப்பீர்கள் என்பதை எழுத்தில் ஒப்புக்கொண்டு தொடங்குங்கள்.',
        requestedAsset: 'Real photo of a project timeline checklist on desk',
        preferredTags: ['poster', 'avatar'],
        assetKeywords: ['scope', 'timeline', 'checklist', 'plan'],
        layout: 'story-alt',
        pointSummary: 'Deliverables மற்றும் கால அளவை வேலை தொடங்கும் முன் தெளிவாக உறுதிப்படுத்தவும்.',
      },
      {
        title: 'Consistent Updates',
        line1: 'நேர்மையான Communication மூலம்',
        highlight1: 'Communication',
        line2: 'நீண்டகால நம்பிக்கை உருவாக்குங்கள்',
        highlight2: 'நம்பிக்கை',
        voiceover: 'சரியான நேரத்தில் update கொடுப்பதே அடுத்தடுத்த வாய்ப்புகளையும் பரிந்துரைகளையும் தரும்.',
        requestedAsset: 'Mentor discussing client communication habits with students',
        preferredTags: ['person-photo', 'logo'],
        assetKeywords: ['meeting', 'call', 'mentor', 'communication'],
        layout: 'story-alt',
        pointSummary: 'நேர்மையான progress update மூலம் Client நம்பிக்கையை தொடர்ந்து பேணுங்கள்.',
      },
    ],
    ctaLine1: (kw) => `${kw} என Comment`,
    ctaHighlight1: (kw) => kw,
    ctaLine2: 'Save மற்றும் Share செய்யுங்கள்',
    ctaHighlight2: 'Save',
    ctaVoiceover: (kw) => `Freelancing தொடக்க roadmap பெற ${kw} என comment செய்து, save மற்றும் share பண்ணுங்க.`,
    commentQuestion: 'நீங்கள் எந்த skill மூலம் Freelancing தொடங்க திட்டமிடுகிறீர்கள்?',
    hashtags: ['#TechmanCollege', '#FreelancingTamil', '#PortfolioTips', '#TamilYouth', '#CareerSkills'],
  },
];

const GUARANTEE_CLAIM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'go viral guarantee', regex: /\b(go\s+viral|guaranteed\s+viral|viral\s+guaranteed)\b/i },
  { label: 'get rich claim', regex: /\b(get\s+rich|rich\s+quick|easy\s+money|overnight\s+success)\b/i },
  { label: 'guaranteed outcome', regex: /\b(guaranteed\s+(income|job|clients?|results?|views|growth))\b/i },
  { label: '100% promise', regex: /\b100%\s*(job|placement|success|viral|guarantee|income)\b/i },
  { label: 'Tamil guarantee claim', regex: /(உறுதியாக\s+வைரல்|இலகுவாக\s+பணக்காரர்|நிச்சய\s+வருமானம்)/u },
];

export function detectGuaranteeClaims(text: string): string[] {
  const found: string[] = [];
  for (const rule of GUARANTEE_CLAIM_PATTERNS) {
    if (rule.regex.test(text)) {
      found.push(rule.label);
    }
  }
  return found;
}

export function countSpokenWords(text: string): number {
  return sanitizePlainText(text)
    .trim()
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export function getCourseBlueprint(courseId: TechmanCourseId): CourseBlueprint {
  if (courseId === 'custom') return TECHMAN_COURSES[0];
  return TECHMAN_COURSES.find((c) => c.id === courseId) ?? TECHMAN_COURSES[0];
}

export function parseVoiceTimingInput(raw: string): number[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  const tokens = cleaned
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const values: number[] = [];
  for (const token of tokens) {
    const mmss = token.match(/^(\d+):(\d+(?:\.\d+)?)$/);
    const num = mmss ? Number(mmss[1]) * 60 + Number(mmss[2]) : Number(token.replace(/s$/i, ''));
    if (Number.isFinite(num) && num >= 0) {
      values.push(Number(num.toFixed(2)));
    }
  }
  return values;
}

function buildHashtagFromTopic(topic: string, fallback: string): string {
  const words = sanitizePlainText(topic)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 2);
  if (words.length === 0) return fallback;
  const joined = words
    .map((w) => (/^[a-zA-Z]/.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join('');
  return joined.length >= 2 ? `#${joined}` : fallback;
}

function ensureFiveHashtags(raw: string[], fallback: [string, string, string, string, string]): [string, string, string, string, string] {
  const result: string[] = [];
  const seen = new Set<string>();
  const addTag = (item: string) => {
    const cleaned = sanitizePlainText(item).trim().replace(/\s+/g, '');
    if (!cleaned) return;
    const tag = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    if (tag.length < 2) return;
    const key = tag.toLowerCase();
    if (!seen.has(key) && result.length < 5) {
      seen.add(key);
      result.push(tag);
    }
  };
  raw.forEach(addTag);
  fallback.forEach(addTag);
  const extras = ['#TechmanCollege', '#TamilReels', '#SkillLearning', '#TamilTech', '#CareerGrowth'];
  extras.forEach(addTag);
  return [result[0], result[1], result[2], result[3], result[4]];
}

function pickHighlightWord(lineText: string, preferred?: string): string {
  const cleanLine = sanitizePlainText(lineText).trim();
  const tokens = cleanLine.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';
  const cleanPref = sanitizePlainText(preferred || '').trim();
  if (cleanPref) {
    const prefLower = cleanPref.toLowerCase();
    const matched = tokens.find(
      (t) => t.replace(/[.,?!:"']/g, '').toLowerCase() === prefLower.replace(/[.,?!:"']/g, '')
    );
    if (matched) return cleanPref;
  }
  const englishToken = tokens.find((t) => /^[A-Za-z][A-Za-z0-9-]{1,}$/.test(t.replace(/[.,?!:"']/g, '')));
  if (englishToken) return englishToken.replace(/[.,?!:"']/g, '');
  const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
  return longest.replace(/[.,?!:"']/g, '');
}

function scheduleWordReveals(
  lines: Array<{ text: string; highlight: string }>,
  sceneStartSec: number,
  sceneDurationSec: number,
  isHook: boolean
): DirectorTextLine[] {
  const capped = lines
    .map((l) => ({
      text: sanitizePlainText(l.text).trim(),
      highlight: sanitizePlainText(l.highlight).trim(),
    }))
    .filter((l) => l.text.length > 0)
    .slice(0, 2);

  if (capped.length === 0) return [];

  const splitLines = capped.map((l) => ({
    text: l.text,
    highlight: pickHighlightWord(l.text, l.highlight),
    tokens: l.text.split(/\s+/).filter(Boolean),
  }));

  const totalTokens = splitLines.reduce((sum, l) => sum + l.tokens.length, 0) || 1;
  // Hook words complete comfortably within 2.0s; content scenes reveal in sync across speaking body (~72% of duration)
  const revealSpan = isHook
    ? Math.min(1.65, Math.max(0.75, sceneDurationSec * 0.52))
    : Math.min(Math.max(1.2, totalTokens / 2.6), Math.max(1.0, sceneDurationSec * 0.72));
  const step = totalTokens > 1 ? revealSpan / (totalTokens - 1) : 0;

  let globalIdx = 0;
  return splitLines.map((line) => {
    const hlNorm = line.highlight.replace(/[.,?!:"']/g, '').toLowerCase();
    let hlMarked = false;
    const words: DirectorWordReveal[] = line.tokens.map((tok) => {
      const reveal_sec = Number((sceneStartSec + (isHook && globalIdx === 0 ? 0 : globalIdx * step)).toFixed(2));
      globalIdx += 1;
      const tokNorm = tok.replace(/[.,?!:"']/g, '').toLowerCase();
      const is_highlight = !hlMarked && hlNorm.length > 0 && tokNorm === hlNorm;
      if (is_highlight) hlMarked = true;
      return { word: tok, reveal_sec, is_highlight };
    });
    return {
      text: line.text,
      highlight_word: line.highlight,
      reveal_sec: words[0]?.reveal_sec ?? Number(sceneStartSec.toFixed(2)),
      words,
    };
  });
}

function matchAvailableAsset(
  availableAssets: DirectorAvailableAsset[],
  preferredTags: Array<MediaAssetMeta['tag']>,
  keywords: string[],
  usedIds: Set<string>
): DirectorAvailableAsset | null {
  const candidates = availableAssets.filter((a) => a.tag !== 'reference-video');
  if (candidates.length === 0) return null;

  let best: { asset: DirectorAvailableAsset; score: number } | null = null;
  for (const asset of candidates) {
    let score = 0;
    const lowerName = asset.name.toLowerCase();
    for (const kw of keywords) {
      if (lowerName.includes(kw.toLowerCase())) score += 4;
    }
    const tagRank = preferredTags.indexOf(asset.tag);
    if (tagRank !== -1) score += 3 - tagRank;
    if (usedIds.has(asset.id)) score -= 2;
    if (score >= 4 && (!best || score > best.score)) {
      best = { asset, score };
    }
  }
  if (best) return best.asset;

  // If user explicitly provided unused visual assets matching preferred tag, use them honestly
  const unusedByTag = candidates.find((a) => !usedIds.has(a.id) && preferredTags.includes(a.tag));
  return unusedByTag ?? null;
}

export function formatDirectorCaption(caption: Omit<DirectorReelPlan['caption'], 'full_text'>): string {
  const numbered = caption.numbered_points
    .map((p, idx) => `${idx + 1}. ${sanitizePlainText(p).replace(/^\d+\.\s*/, '').trim()}`)
    .filter((line) => line.length > 3)
    .join('\n');
  return [
    sanitizePlainText(caption.hook_line).trim(),
    numbered,
    sanitizePlainText(caption.comment_question).trim(),
    sanitizePlainText(caption.roadmap_cta_line).trim(),
    sanitizePlainText(caption.save_line).trim(),
    sanitizePlainText(caption.send_line).trim(),
    caption.hashtags.join(' '),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function buildCustomBeats(topic: string): CourseBeatTemplate[] {
  const shortTopic = topic.split(/\s+/).slice(0, 3).join(' ');
  return [
    {
      title: 'Core Goal',
      line1: `${shortTopic} க்கு`,
      highlight1: shortTopic.split(/\s+/)[0] || shortTopic,
      line2: 'தெளிவான Goal அமைக்கவும்',
      highlight2: 'Goal',
      voiceover: `${topic} தொடங்குவதற்கு முன், ஒரே தெளிவான இலக்கை முடிவு செய்து கொள்ளுங்கள்.`,
      requestedAsset: `Real classroom or workspace photo introducing ${topic}`,
      preferredTags: ['person-photo', 'poster'],
      assetKeywords: topic.split(/\s+/),
      layout: 'story-alt',
      pointSummary: `${shortTopic} க்கு தெளிவான ஒரே இலக்கை முதலில் தீர்மானிக்கவும்.`,
      hasImpact: true,
    },
    {
      title: 'Foundation Step',
      line1: 'அடிப்படை Tools மட்டும்',
      highlight1: 'Tools',
      line2: 'முதலில் கற்றுக்கொள்ளுங்கள்',
      highlight2: 'கற்றுக்கொள்ளுங்கள்',
      voiceover: 'அதிக கருவிகளை சேர்த்து குழப்பாமல், தேவையான அடிப்படை Tool இல் பயிற்சி செய்யுங்கள்.',
      requestedAsset: `Close-up real photo showing the main tool used for ${topic}`,
      preferredTags: ['poster', 'background'],
      assetKeywords: ['tool', 'laptop', 'screen', 'lab'],
      layout: 'story-alt',
      pointSummary: 'தேவையற்ற கருவிகளை தவிர்த்து அடிப்படை Tools ஐ மட்டும் பழகவும்.',
    },
    {
      title: 'Structured Flow',
      line1: 'சிறிய Steps ஆக',
      highlight1: 'Steps',
      line2: 'தினமும் பயிற்சி செய்யுங்கள்',
      highlight2: 'பயிற்சி',
      voiceover: 'பெரிய தலைப்பை சிறிய படிகளாக பிரித்து செய்தால் குழப்பம் இல்லாமல் முன்னேறலாம்.',
      requestedAsset: `Behind-the-scenes clip practicing ${topic} step by step`,
      preferredTags: ['person-photo', 'poster'],
      assetKeywords: ['step', 'practice', 'workflow', 'student'],
      layout: 'manual-vs-ai',
      pointSummary: 'பெரிய வேலையை சிறிய Steps ஆக பிரித்து வரிசையாக பயிற்சி செய்யவும்.',
      hasImpact: true,
    },
    {
      title: 'Review & Feedback',
      line1: 'உங்கள் வேலையை நேரில்',
      highlight1: 'வேலையை',
      line2: 'சரிபார்த்து மேம்படுத்துங்கள்',
      highlight2: 'மேம்படுத்துங்கள்',
      voiceover: 'செய்து முடித்த பிறகு mentor அல்லது நண்பர்களிடம் காட்டி தெளிவாக திருத்துங்கள்.',
      requestedAsset: 'Instructor reviewing real student work in the Techman lab',
      preferredTags: ['person-photo', 'avatar'],
      assetKeywords: ['review', 'mentor', 'feedback', 'teacher'],
      layout: 'story-alt',
      pointSummary: 'செய்த வேலையை சரிபார்த்து feedback அடிப்படையில் மேம்படுத்தவும்.',
    },
    {
      title: 'Real Sample',
      line1: 'முடிந்த Project ஐ',
      highlight1: 'Project',
      line2: 'Portfolio வில் சேர்க்கவும்',
      highlight2: 'Portfolio',
      voiceover: 'ஒவ்வொரு பயிற்சியையும் முடிந்த project ஆக சேமித்தால் திறமையை நேரில் காட்டலாம்.',
      requestedAsset: `Approved final student sample poster or screen for ${topic}`,
      preferredTags: ['poster', 'logo'],
      assetKeywords: ['portfolio', 'project', 'sample', 'result'],
      layout: 'story-alt',
      pointSummary: 'முடிந்த ஒவ்வொரு நடைமுறை Project ஐயும் Portfolio வில் சேர்த்து வைக்கவும்.',
    },
  ];
}

function buildSceneTimings(
  sceneCount: number,
  contentCount: number,
  voiceStartTimings?: number[]
): { windows: Array<{ start: number; end: number }>; synced: boolean } {
  const validVoice = (voiceStartTimings ?? [])
    .filter((n) => Number.isFinite(n) && n >= 0)
    .map((n) => Number(n.toFixed(2)));

  if (validVoice.length >= sceneCount) {
    const starts = validVoice.slice(0, sceneCount);
    for (let i = 1; i < starts.length; i += 1) {
      if (starts[i] <= starts[i - 1] + 0.6) {
        starts[i] = Number((starts[i - 1] + 0.6).toFixed(2));
      }
    }
    const lastDur = 4.5;
    let totalEnd = Number((starts[starts.length - 1] + lastDur).toFixed(2));
    if (totalEnd < 24) totalEnd = 24;
    if (totalEnd > 35 && starts[starts.length - 1] <= 32.5) totalEnd = 35;

    return {
      synced: true,
      windows: starts.map((start, idx) => ({
        start,
        end: idx === starts.length - 1 ? totalEnd : starts[idx + 1],
      })),
    };
  }

  // Strictly lands inside 24–35 s with hook 3.5–4.0 s, each content scene 4.2–5.0 s, CTA 4.5–5.0 s
  const hookDur = 3.5;
  const contentDur = contentCount === 3 ? 5.0 : contentCount === 4 ? 4.8 : 4.5;
  const ctaDur = contentCount === 3 ? 5.5 : contentCount === 4 ? 5.0 : 4.5;
  const clampedCta = Math.min(5.0, ctaDur);
  const adjustedHook = contentCount === 3 ? 4.0 : hookDur;

  const durations = [adjustedHook, ...Array(contentCount).fill(contentDur), clampedCta];
  let cursor = 0;
  const windows = durations.map((d) => {
    const start = Number(cursor.toFixed(2));
    cursor += d;
    return { start, end: Number(cursor.toFixed(2)) };
  });
  return { windows, synced: false };
}

function buildSfxForScene(
  sceneIndex: number,
  role: 'hook' | 'content' | 'cta',
  startSec: number,
  lines: DirectorTextLine[],
  hasImpact: boolean
): DirectorSfxEvent[] {
  const events: DirectorSfxEvent[] = [];
  if (sceneIndex > 0) {
    events.push({
      time_sec: Number(startSec.toFixed(2)),
      type: 'whoosh',
      cue: `Scene ${sceneIndex + 1} transition whoosh`,
    });
  }
  lines.forEach((line, lineIdx) => {
    events.push({
      time_sec: Number(line.reveal_sec.toFixed(2)),
      type: 'pop',
      cue: `Line ${lineIdx + 1} word-pop reveal: "${line.text}"`,
    });
  });
  if (hasImpact) {
    events.push({
      time_sec: Number((startSec + 0.12).toFixed(2)),
      type: 'impact',
      cue: `Key point impact emphasis on scene ${sceneIndex + 1}`,
    });
  }
  if (role === 'cta') {
    events.push({
      time_sec: Number((startSec + 0.08).toFixed(2)),
      type: 'ding',
      cue: 'Final CTA keyword ding cue',
    });
  }
  return events.sort((a, b) => a.time_sec - b.time_sec);
}

/**
 * Generates a strictly structured, schema-valid Techman College Tamil Instagram
 * Reels Director JSON plan without emojis, fabricated photos, or invented stats.
 */
export function buildDirectorPlan(input: DirectorBuildInput): DirectorReelPlan {
  const blueprint = getCourseBlueprint(input.courseArea);
  const cleanTopic = sanitizePlainText(input.topic).trim() || blueprint.defaultTopic;
  const isCustomTopic =
    input.courseArea === 'custom' ||
    cleanTopic.toLowerCase() !== blueprint.defaultTopic.toLowerCase();
  const preset = STYLE_PRESETS[input.stylePreset] ?? STYLE_PRESETS['dark-lime'];
  const contentCount: 3 | 4 | 5 =
    input.contentSceneCount === 3 || input.contentSceneCount === 5 ? input.contentSceneCount : 4;
  const ctaKeyword = sanitizeCtaKeyword(input.ctaKeyword || blueprint.defaultKeyword);
  const totalSceneCount = contentCount + 2;
  const { windows, synced } = buildSceneTimings(
    totalSceneCount,
    contentCount,
    input.voiceStartTimings
  );

  const usedAssetIds = new Set<string>();
  const availableAssetsUsed: string[] = [];
  const missingAssets: DirectorMissingAsset[] = [];

  const shortCustomTopic = cleanTopic.split(/\s+/).slice(0, 3).join(' ');
  const hookL1 = isCustomTopic && input.courseArea === 'custom' ? `${shortCustomTopic} எளிதாக` : blueprint.hookLine1;
  const hookL2 = isCustomTopic && input.courseArea === 'custom' ? 'கற்க வேண்டுமா?' : blueprint.hookLine2;
  const hookVo =
    isCustomTopic && input.courseArea === 'custom'
      ? `${cleanTopic} சரியான வரிசையில் கற்க வேண்டுமா, இந்த எளிய வழியை பாருங்கள்.`
      : isCustomTopic
        ? `${cleanTopic} — ${blueprint.hookVoiceover}`
        : blueprint.hookVoiceover;

  const hookWindow = windows[0];
  const hookDur = Number((hookWindow.end - hookWindow.start).toFixed(2));
  const hookLines = scheduleWordReveals(
    [
      { text: hookL1, highlight: isCustomTopic && input.courseArea === 'custom' ? shortCustomTopic.split(/\s+/)[0] : blueprint.hookHighlight1 },
      { text: hookL2, highlight: isCustomTopic && input.courseArea === 'custom' ? 'வேண்டுமா?' : blueprint.hookHighlight2 },
    ],
    hookWindow.start,
    hookDur,
    true
  );

  const hookMatched = matchAvailableAsset(
    input.availableAssets,
    ['person-photo', 'poster'],
    [input.courseArea, ...cleanTopic.split(/\s+/)],
    usedAssetIds
  );
  if (hookMatched) {
    usedAssetIds.add(hookMatched.id);
    if (!availableAssetsUsed.includes(hookMatched.name)) availableAssetsUsed.push(hookMatched.name);
  } else {
    missingAssets.push({
      scene_index: 1,
      scene_role: 'hook',
      needed: blueprint.hookAssetNeed,
      reason: 'No matching real uploaded photo or clip was found; using bold typographic hook layout.',
    });
  }

  const scenes: DirectorScene[] = [
    {
      id: 'scene-1-hook',
      index: 1,
      role: 'hook',
      title: 'Hook',
      start_sec: hookWindow.start,
      end_sec: hookWindow.end,
      duration_sec: hookDur,
      transition_in: 'none',
      lines: hookLines,
      visual: {
        mode: hookMatched ? 'asset' : 'typographic',
        asset_name: hookMatched ? hookMatched.name : null,
        asset_id: hookMatched ? hookMatched.id : null,
        layout: 'hook-list',
        typographic_note: hookMatched
          ? `Display uploaded asset "${hookMatched.name}" cleanly below the opening two-line hook inside the safe zone.`
          : 'High-contrast two-line display headline with accent keyword pill and draw-on divider bar.',
        requested_asset: hookMatched ? null : blueprint.hookAssetNeed,
        invert_surface: false,
      },
      voiceover_line: sanitizePlainText(hookVo),
      voiceover_word_count: countSpokenWords(hookVo),
      sfx: buildSfxForScene(0, 'hook', hookWindow.start, hookLines, true),
    },
  ];

  const sourceBeats = input.courseArea === 'custom' ? buildCustomBeats(cleanTopic) : blueprint.beats;
  const chosenBeats = sourceBeats.slice(0, contentCount);

  chosenBeats.forEach((beat, bIdx) => {
    const sceneIdx = bIdx + 2;
    const win = windows[bIdx + 1];
    const dur = Number((win.end - win.start).toFixed(2));
    const lines = scheduleWordReveals(
      [
        { text: beat.line1, highlight: beat.highlight1 },
        { text: beat.line2, highlight: beat.highlight2 },
      ],
      win.start,
      dur,
      false
    );

    const matched = matchAvailableAsset(
      input.availableAssets,
      beat.preferredTags,
      beat.assetKeywords,
      usedAssetIds
    );
    if (matched) {
      usedAssetIds.add(matched.id);
      if (!availableAssetsUsed.includes(matched.name)) availableAssetsUsed.push(matched.name);
    } else {
      missingAssets.push({
        scene_index: sceneIdx,
        scene_role: 'content',
        needed: beat.requestedAsset,
        reason: 'Using kinetic typographic card design until a real photo or clip is uploaded.',
      });
    }

    scenes.push({
      id: `scene-${sceneIdx}-content`,
      index: sceneIdx,
      role: 'content',
      title: beat.title,
      start_sec: win.start,
      end_sec: win.end,
      duration_sec: dur,
      transition_in: input.transition,
      lines,
      visual: {
        mode: matched ? 'asset' : 'typographic',
        asset_name: matched ? matched.name : null,
        asset_id: matched ? matched.id : null,
        layout: beat.layout,
        typographic_note: matched
          ? `Frame real asset "${matched.name}" beneath two concise text lines; keep bottom 400 px clear.`
          : `Alternating typographic layout (${beat.layout}) with scene index 0${sceneIdx}, divider rule, and accent highlight per line.`,
        requested_asset: matched ? null : beat.requestedAsset,
        invert_surface: bIdx % 2 === 0,
      },
      voiceover_line: sanitizePlainText(beat.voiceover),
      voiceover_word_count: countSpokenWords(beat.voiceover),
      sfx: buildSfxForScene(sceneIdx - 1, 'content', win.start, lines, Boolean(beat.hasImpact)),
    });
  });

  const ctaIdx = totalSceneCount;
  const ctaWin = windows[totalSceneCount - 1];
  const ctaDur = Number((ctaWin.end - ctaWin.start).toFixed(2));
  const ctaVo = blueprint.ctaVoiceover(ctaKeyword);
  const ctaLines = scheduleWordReveals(
    [
      { text: blueprint.ctaLine1(ctaKeyword), highlight: blueprint.ctaHighlight1(ctaKeyword) },
      { text: blueprint.ctaLine2, highlight: blueprint.ctaHighlight2 },
    ],
    ctaWin.start,
    ctaDur,
    false
  );

  const logoOrAvatar = matchAvailableAsset(
    input.availableAssets,
    ['logo', 'avatar'],
    ['techman', 'logo', 'college', 'avatar'],
    new Set()
  );
  if (logoOrAvatar && !availableAssetsUsed.includes(logoOrAvatar.name)) {
    availableAssetsUsed.push(logoOrAvatar.name);
  } else if (!logoOrAvatar) {
    missingAssets.push({
      scene_index: ctaIdx,
      scene_role: 'cta',
      needed: 'Official TECHMAN COLLEGE logo PNG (transparent background)',
      reason: 'Optional brand emblem for the closing end card; rendering clean typographic TECHMAN COLLEGE footer meanwhile.',
    });
  }

  scenes.push({
    id: `scene-${ctaIdx}-cta`,
    index: ctaIdx,
    role: 'cta',
    title: 'Call to Action',
    start_sec: ctaWin.start,
    end_sec: ctaWin.end,
    duration_sec: ctaDur,
    transition_in: input.transition,
    lines: ctaLines,
    visual: {
      mode: logoOrAvatar ? 'asset' : 'typographic',
      asset_name: logoOrAvatar ? logoOrAvatar.name : null,
      asset_id: logoOrAvatar ? logoOrAvatar.id : null,
      layout: 'cta-card',
      typographic_note: 'Centered call-to-action card showcasing single keyword highlight, save/share cue, and TECHMAN COLLEGE end card.',
      requested_asset: logoOrAvatar ? null : 'Official TECHMAN COLLEGE logo PNG',
      invert_surface: false,
    },
    voiceover_line: sanitizePlainText(ctaVo),
    voiceover_word_count: countSpokenWords(ctaVo),
    sfx: buildSfxForScene(ctaIdx - 1, 'cta', ctaWin.start, ctaLines, false),
  });

  const totalDurationSec = Number(windows[windows.length - 1].end.toFixed(2));
  const totalWords = scenes.reduce((sum, s) => sum + s.voiceover_word_count, 0);
  const estimatedWps = Number((totalWords / Math.max(1, totalDurationSec)).toFixed(2));

  const customTopicTag = buildHashtagFromTopic(cleanTopic, blueprint.hashtags[2]);
  const hashtags = ensureFiveHashtags(
    isCustomTopic ? ['#TechmanCollege', customTopicTag, ...blueprint.hashtags] : [...blueprint.hashtags],
    blueprint.hashtags
  );

  const captionBase = {
    hook_line: `${cleanTopic} — ${hookL1} ${hookL2}`,
    numbered_points: chosenBeats.map((b) => b.pointSummary),
    comment_question:
      input.courseArea === 'custom'
        ? `${cleanTopic} குறித்து உங்கள் அடுத்த கேள்வி என்ன?`
        : blueprint.commentQuestion,
    roadmap_cta_line: `Comment ${ctaKeyword} for the full roadmap.`,
    save_line: 'SAVE இந்த Reel ஐ உங்கள் அடுத்த பயிற்சி நேரத்திற்கு சேமித்து வையுங்கள்.',
    send_line: 'SEND இதை கற்க விரும்பும் ஒரு நண்பருக்கு பகிருங்கள்.',
    cta_keyword: ctaKeyword,
    hashtags,
  };

  return {
    brand: TECHMAN_BRAND_NAME,
    course_area: input.courseArea,
    topic: cleanTopic,
    format: {
      width: REEL_WIDTH,
      height: REEL_HEIGHT,
      aspect_ratio: '9:16',
      fps: FPS,
      duration_sec: totalDurationSec,
      safe_zone_px: {
        top: TECHMAN_SAFE_TOP_PX,
        bottom: TECHMAN_SAFE_BOTTOM_PX,
      },
    },
    style: {
      preset_id: preset.id,
      reference_note:
        sanitizePlainText(input.referenceNote || '').trim() ||
        `${preset.name} palette & kinetic pacing only (no third-party logos or characters).`,
      palette: {
        background: preset.bgPrimary,
        surface: preset.surface,
        text: preset.textPrimary,
        muted: preset.textMuted,
        accent: preset.accent,
      },
      display_font: preset.displayFont,
      body_font: preset.bodyFont,
      top_progress_bar: true,
      default_transition: input.transition,
      text_animation: 'word-pop-blur-overshoot',
      brand_footer: TECHMAN_BRAND_NAME,
    },
    scenes,
    voice_over: {
      language: 'ta-en',
      target_wps: 2.5,
      estimated_wps: estimatedWps,
      total_words: totalWords,
      synced_to_timings: synced,
      lines: scenes.map((s) => ({
        scene_index: s.index,
        start_sec: s.start_sec,
        end_sec: s.end_sec,
        text: s.voiceover_line,
        word_count: s.voiceover_word_count,
      })),
    },
    audio_mix: {
      background_music_style: input.musicStyle ?? 'pulse-minimal',
      music_volume_db: -18,
      duck_under_voice_db: 11,
      sfx_volume_db: -16,
      voice_target_lufs: -15,
      peak_ceiling_db: -1.5,
    },
    caption: {
      ...captionBase,
      full_text: formatDirectorCaption(captionBase),
    },
    contains_realistic_ai_content: input.containsRealisticAi,
    ai_label_reminder: input.containsRealisticAi ? TECHMAN_AI_LABEL_REMINDER : null,
    available_assets_used: availableAssetsUsed,
    missing_assets: missingAssets,
    rules_note: TECHMAN_DIRECTOR_RULES_NOTE,
  };
}

export interface RawAiDirectorPayload {
  topic?: string;
  cta_keyword?: string;
  scenes?: Array<{
    role?: string;
    title?: string;
    duration_sec?: number;
    line1?: string;
    highlight1?: string;
    line2?: string;
    highlight2?: string;
    asset_name?: string | null;
    requested_asset?: string | null;
    layout?: string;
    voiceover_line?: string;
    has_impact?: boolean;
  }>;
  caption?: {
    hook_line?: string;
    numbered_points?: string[];
    comment_question?: string;
    save_line?: string;
    send_line?: string;
    hashtags?: string[];
  };
}

/**
 * Normalizes a structured AI draft from /api/director-plan into a strict
 * DirectorReelPlan with sanitized plain text, real-asset verification,
 * voice timing alignment, word-level reveals, and SFX cues.
 */
export function normalizeAiDirectorPayload(
  raw: RawAiDirectorPayload,
  input: DirectorBuildInput
): DirectorReelPlan {
  const fallback = buildDirectorPlan(input);
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length < 5) {
    throw new Error('AI response contained fewer than 5 scenes (need hook, 3-5 content beats, and CTA).');
  }

  const hookRaw = rawScenes[0];
  const ctaRaw = rawScenes[rawScenes.length - 1];
  const contentRaw = rawScenes.slice(1, rawScenes.length - 1).slice(0, 5);
  if (contentRaw.length < 3) {
    throw new Error('AI response must include between 3 and 5 content scenes.');
  }

  const ordered = [
    { ...hookRaw, _role: 'hook' as const },
    ...contentRaw.map((c) => ({ ...c, _role: 'content' as const })),
    { ...ctaRaw, _role: 'cta' as const },
  ];

  const validAssetByName = new Map(
    input.availableAssets
      .filter((a) => a.tag !== 'reference-video')
      .map((a) => [a.name.trim().toLowerCase(), a])
  );

  const validVoice = (input.voiceStartTimings ?? []).filter((n) => Number.isFinite(n) && n >= 0);
  let windows: Array<{ start: number; end: number }> = [];
  let synced = false;
  if (validVoice.length >= ordered.length) {
    const built = buildSceneTimings(ordered.length, contentRaw.length, validVoice);
    windows = built.windows;
    synced = true;
  } else {
    let cursor = 0;
    const rawDurs = ordered.map((s) => {
      const n = Number(s.duration_sec);
      if (s._role === 'hook') return Number.isFinite(n) ? Math.max(3, Math.min(4, n)) : 3.5;
      return Number.isFinite(n) ? Math.max(4, Math.min(5, n)) : 4.5;
    });
    const sum = rawDurs.reduce((a, b) => a + b, 0);
    const scale = sum < 24 ? 24.5 / sum : sum > 35 ? 34.5 / sum : 1;
    windows = rawDurs.map((d) => {
      const start = Number(cursor.toFixed(2));
      cursor += d * scale;
      return { start, end: Number(cursor.toFixed(2)) };
    });
  }

  const usedNames: string[] = [];
  const missingAssets: DirectorMissingAsset[] = [];
  const validLayouts = new Set<DirectorSceneVisual['layout']>([
    'hook-list',
    'story-alt',
    'manual-vs-ai',
    'cta-card',
    'promo-poster',
  ]);

  const scenes: DirectorScene[] = ordered.map((item, idx) => {
    const sceneIndex = idx + 1;
    const win = windows[idx];
    const dur = Number((win.end - win.start).toFixed(2));
    const line1 = sanitizePlainText(String(item.line1 || '')).trim();
    const line2 = sanitizePlainText(String(item.line2 || '')).trim();
    const fbScene = fallback.scenes[Math.min(idx, fallback.scenes.length - 1)];
    const lines = scheduleWordReveals(
      line1
        ? [
            { text: line1, highlight: String(item.highlight1 || '') },
            ...(line2 ? [{ text: line2, highlight: String(item.highlight2 || '') }] : []),
          ]
        : fbScene.lines.map((l) => ({ text: l.text, highlight: l.highlight_word })),
      win.start,
      dur,
      item._role === 'hook'
    );

    const candidateAssetName = sanitizePlainText(String(item.asset_name || '')).trim().toLowerCase();
    const matched = candidateAssetName ? validAssetByName.get(candidateAssetName) ?? null : null;
    const requested = sanitizePlainText(String(item.requested_asset || '')).trim();

    if (matched) {
      if (!usedNames.includes(matched.name)) usedNames.push(matched.name);
    } else {
      missingAssets.push({
        scene_index: sceneIndex,
        scene_role: item._role,
        needed: requested || fbScene.visual.requested_asset || `Real photo or clip for scene ${sceneIndex}`,
        reason: 'Using kinetic typographic layout because no matching real uploaded asset was available.',
      });
    }

    const layout: DirectorSceneVisual['layout'] =
      item._role === 'cta'
        ? 'cta-card'
        : validLayouts.has(item.layout as DirectorSceneVisual['layout'])
          ? (item.layout as DirectorSceneVisual['layout'])
          : fbScene.visual.layout;

    const vo = sanitizePlainText(String(item.voiceover_line || fbScene.voiceover_line)).trim();
    return {
      id: `scene-${sceneIndex}-${item._role}`,
      index: sceneIndex,
      role: item._role,
      title: sanitizePlainText(String(item.title || fbScene.title)).trim().slice(0, 32) || fbScene.title,
      start_sec: win.start,
      end_sec: win.end,
      duration_sec: dur,
      transition_in: idx === 0 ? 'none' : input.transition,
      lines,
      visual: {
        mode: matched ? 'asset' : 'typographic',
        asset_name: matched ? matched.name : null,
        asset_id: matched ? matched.id : null,
        layout,
        typographic_note: matched
          ? `Display uploaded asset "${matched.name}" inside safe zone.`
          : `Typographic ${layout} panel matching ${fallback.style.preset_id}.`,
        requested_asset: matched ? null : requested || fbScene.visual.requested_asset,
        invert_surface: item._role === 'content' && idx % 2 === 1,
      },
      voiceover_line: vo,
      voiceover_word_count: countSpokenWords(vo),
      sfx: buildSfxForScene(idx, item._role, win.start, lines, Boolean(item.has_impact || idx === 0)),
    };
  });

  const ctaKeyword = sanitizeCtaKeyword(raw.cta_keyword || input.ctaKeyword || fallback.caption.cta_keyword);
  const rawCap = raw.caption ?? {};
  const numberedPoints = Array.isArray(rawCap.numbered_points)
    ? rawCap.numbered_points.map((p) => sanitizePlainText(String(p)).trim()).filter(Boolean).slice(0, 5)
    : [];
  const hashtags = ensureFiveHashtags(
    Array.isArray(rawCap.hashtags) ? rawCap.hashtags.map((h) => String(h)) : [],
    fallback.caption.hashtags
  );
  const captionBase = {
    hook_line: sanitizePlainText(String(rawCap.hook_line || fallback.caption.hook_line)).trim(),
    numbered_points: numberedPoints.length > 0 ? numberedPoints : fallback.caption.numbered_points,
    comment_question: sanitizePlainText(String(rawCap.comment_question || fallback.caption.comment_question)).trim(),
    roadmap_cta_line: `Comment ${ctaKeyword} for the full roadmap.`,
    save_line: sanitizePlainText(String(rawCap.save_line || fallback.caption.save_line)).trim(),
    send_line: sanitizePlainText(String(rawCap.send_line || fallback.caption.send_line)).trim(),
    cta_keyword: ctaKeyword,
    hashtags,
  };

  const totalDurationSec = Number(windows[windows.length - 1].end.toFixed(2));
  const totalWords = scenes.reduce((sum, s) => sum + s.voiceover_word_count, 0);

  return {
    ...fallback,
    topic: sanitizePlainText(String(raw.topic || fallback.topic)).trim() || fallback.topic,
    format: {
      ...fallback.format,
      duration_sec: totalDurationSec,
    },
    scenes,
    voice_over: {
      ...fallback.voice_over,
      total_words: totalWords,
      estimated_wps: Number((totalWords / Math.max(1, totalDurationSec)).toFixed(2)),
      synced_to_timings: synced,
      lines: scenes.map((s) => ({
        scene_index: s.index,
        start_sec: s.start_sec,
        end_sec: s.end_sec,
        text: s.voiceover_line,
        word_count: s.voiceover_word_count,
      })),
    },
    caption: {
      ...captionBase,
      full_text: formatDirectorCaption(captionBase),
    },
    available_assets_used: usedNames,
    missing_assets: missingAssets,
  };
}

/**
 * Validates any DirectorReelPlan JSON object against all Techman College video
 * director constraints (safe zone, pacing, hook length, real assets, SFX, etc.).
 */
export function validateDirectorPlan(
  plan: DirectorReelPlan,
  availableAssetNames: string[]
): DirectorRuleCheck[] {
  const rawSerialized = JSON.stringify(plan);
  const scenes = Array.isArray(plan.scenes) ? plan.scenes : [];
  const hook = scenes[0];
  const cta = scenes[scenes.length - 1];
  const contentScenes = scenes.filter((s) => s.role === 'content');
  const hookOnScreen = hook ? hook.lines.map((l) => l.text).join(' ') : '';
  const hookWordCount = countSpokenWords(hookOnScreen);
  const dur = Number(plan.format?.duration_sec ?? 0);

  const maxLinesPerScene = scenes.reduce((max, s) => Math.max(max, s.lines?.length ?? 0), 0);
  const everyLineHasHighlight = scenes.every((s) =>
    (s.lines ?? []).every((l) => Boolean(l.highlight_word && l.highlight_word.trim().length > 0))
  );

  const allowedSet = new Set(availableAssetNames.map((n) => n.trim().toLowerCase()));
  const unknownAssets = scenes
    .filter((s) => s.visual?.mode === 'asset')
    .map((s) => s.visual.asset_name || '')
    .filter((name) => !name || !allowedSet.has(name.toLowerCase()));

  const allSfx = scenes.flatMap((s) => s.sfx ?? []);
  const hasWhoosh = scenes.slice(1).every((s) => (s.sfx ?? []).some((e) => e.type === 'whoosh'));
  const hasPop = scenes.every((s) => (s.sfx ?? []).some((e) => e.type === 'pop'));
  const hasImpact = allSfx.some((e) => e.type === 'impact');
  const hasDing = Boolean(cta && (cta.sfx ?? []).some((e) => e.type === 'ding'));

  const cap = plan.caption;
  const tagCount = Array.isArray(cap?.hashtags) ? cap.hashtags.filter((t) => /^#\S+/.test(t)).length : 0;
  const hasCaptionParts = Boolean(
    cap?.hook_line?.trim() &&
      Array.isArray(cap?.numbered_points) &&
      cap.numbered_points.length > 0 &&
      cap?.comment_question?.trim() &&
      cap?.roadmap_cta_line?.trim() &&
      cap?.save_line?.trim() &&
      cap?.send_line?.trim()
  );

  const guarantees = detectGuaranteeClaims(rawSerialized);
  const tempLines: ScriptLine[] = scenes.map((s) => ({
    id: s.id,
    role: s.role === 'content' ? 'solution' : s.role,
    label: s.title,
    refStartSec: s.start_sec,
    refEndSec: s.end_sec,
    onScreenText: (s.lines ?? []).map((l) => l.text).join(' '),
    secondaryText: '',
    highlightWord: s.lines?.[0]?.highlight_word ?? '',
    voiceoverText: s.voiceover_line || '',
    captionTa: '',
    assetId: null,
    secondaryAssetIds: [],
    listItems: [],
    leftHeading: '',
    leftText: '',
    rightHeading: '',
    rightText: '',
    counterTarget: null,
    counterSuffix: '',
    animation: 'word-pop',
    templateId: 'story-alt',
    invertSurface: false,
  }));
  const factItems = extractFactCheckItems(tempLines);
  const wps = Number(plan.voice_over?.estimated_wps ?? 0);
  const aiLabelOk =
    !plan.contains_realistic_ai_content ||
    Boolean(plan.ai_label_reminder && /ai/i.test(plan.ai_label_reminder));

  return [
    {
      id: 'format-safe',
      label: '9:16 + safe zone',
      passed:
        plan.format?.width === 1080 &&
        plan.format?.height === 1920 &&
        (plan.format?.safe_zone_px?.top ?? 0) >= 150 &&
        (plan.format?.safe_zone_px?.bottom ?? 0) >= 400,
      detail: `${plan.format?.width ?? 0}x${plan.format?.height ?? 0}, top ${plan.format?.safe_zone_px?.top ?? 0}px / bottom ${plan.format?.safe_zone_px?.bottom ?? 0}px clear`,
    },
    {
      id: 'duration',
      label: 'Length 24-35 s',
      passed: dur >= 24 && dur <= 35,
      detail: `${dur.toFixed(1)} s total`,
    },
    {
      id: 'hook-length',
      label: 'Hook under 8 words',
      passed: Boolean(hook && hook.role === 'hook' && hookWordCount > 0 && hookWordCount < 8),
      detail: `${hookWordCount} on-screen words (${hook?.duration_sec?.toFixed(1) ?? 0} s)`,
    },
    {
      id: 'structure',
      label: 'Hook + 3-5 beats + CTA',
      passed:
        hook?.role === 'hook' &&
        cta?.role === 'cta' &&
        contentScenes.length >= 3 &&
        contentScenes.length <= 5,
      detail: `1 hook + ${contentScenes.length} content + 1 CTA`,
    },
    {
      id: 'lines-highlights',
      label: 'Max 2 lines + accent word',
      passed: maxLinesPerScene > 0 && maxLinesPerScene <= 2 && everyLineHasHighlight,
      detail: `Peak ${maxLinesPerScene} lines/scene`,
    },
    {
      id: 'no-emoji',
      label: 'Zero emoji',
      passed: !hasEmoji(rawSerialized),
      detail: hasEmoji(rawSerialized) ? 'Emoji detected in JSON' : 'Clean plain text',
    },
    {
      id: 'real-assets',
      label: 'Real uploaded assets only',
      passed: unknownAssets.length === 0,
      detail:
        unknownAssets.length === 0
          ? `${plan.available_assets_used?.length ?? 0} matched · ${plan.missing_assets?.length ?? 0} missing listed`
          : `Unlisted asset: ${unknownAssets.join(', ')}`,
    },
    {
      id: 'voice-pace',
      label: 'Voice pace (~2.5 wps)',
      passed: wps >= 1.5 && wps <= 3.4,
      detail: `${wps.toFixed(2)} wps (${plan.voice_over?.total_words ?? 0} words)`,
    },
    {
      id: 'sfx-cues',
      label: 'Whoosh, pop, impact, ding',
      passed: hasWhoosh && hasPop && hasImpact && hasDing,
      detail: [
        hasWhoosh ? 'whoosh' : 'no whoosh',
        hasPop ? 'pop' : 'no pop',
        hasImpact ? 'impact' : 'no impact',
        hasDing ? 'ding' : 'no ding',
      ].join(' · '),
    },
    {
      id: 'caption-hashtags',
      label: 'Caption format + 5 tags',
      passed: hasCaptionParts && tagCount === 5,
      detail: `${tagCount} hashtags`,
    },
    {
      id: 'no-guarantees',
      label: 'No guarantees / fake stats',
      passed: guarantees.length === 0 && factItems.length === 0,
      detail:
        guarantees.length > 0
          ? `Found: ${guarantees.join(', ')}`
          : factItems.length > 0
            ? `${factItems.length} number/claim to confirm in Fact Check`
            : 'No guarantees or unverified claims',
    },
    {
      id: 'brand-footer',
      label: 'TECHMAN COLLEGE footer',
      passed: plan.brand === TECHMAN_BRAND_NAME && plan.style?.brand_footer === TECHMAN_BRAND_NAME,
      detail: plan.style?.brand_footer || 'Missing footer',
    },
    {
      id: 'ai-label',
      label: 'Instagram AI label check',
      passed: aiLabelOk,
      detail: plan.contains_realistic_ai_content
        ? aiLabelOk
          ? 'Reminder attached'
          : 'Missing required AI label reminder'
        : 'Not flagged as realistic AI media',
    },
  ];
}

export function getSelectableDirectorAssets(
  assets: MediaAssetMeta[],
  includeVideos = false
): DirectorAvailableAsset[] {
  return assets
    .filter((a) => (includeVideos || a.tag !== 'reference-video') && isAssetSelectableForScene(a))
    .map((a) => ({
      id: a.id,
      name: a.name,
      tag: a.tag,
      kind: a.kind,
    }));
}

/**
 * Applies a validated Techman College DirectorReelPlan into the active Reel Maker
 * project with word-by-word pop timings, circle-wipe/whoosh transitions, top
 * progress bar, TECHMAN COLLEGE footer, SFX cues, and structured 5-hashtag caption.
 */
export function applyDirectorPlanToProject(
  plan: DirectorReelPlan,
  baseProject: ReelProject
): ReelProject {
  const selectableAssets = baseProject.assets.filter((a) => isAssetSelectableForScene(a));
  const byId = new Map(selectableAssets.map((a) => [a.id, a]));
  const byName = new Map(selectableAssets.map((a) => [a.name.trim().toLowerCase(), a]));

  const lines: ScriptLine[] = plan.scenes.map((scene, idx) => {
    const matchedAsset =
      (scene.visual.asset_id && byId.get(scene.visual.asset_id)) ||
      (scene.visual.asset_name && byName.get(scene.visual.asset_name.trim().toLowerCase())) ||
      null;

    const lineTexts = scene.lines.slice(0, 2).map((l) => sanitizePlainText(l.text).trim()).filter(Boolean);
    const lineHighlights = scene.lines.slice(0, 2).map((l) => sanitizePlainText(l.highlight_word).trim());

    const wordTimings: WordRevealCue[] = [];
    scene.lines.slice(0, 2).forEach((line, lineIdx) => {
      (line.words ?? []).forEach((w) => {
        wordTimings.push({
          word: sanitizePlainText(w.word),
          revealSec: Math.max(0, Number((w.reveal_sec - scene.start_sec).toFixed(2))),
          lineIndex: lineIdx,
          isHighlight: Boolean(w.is_highlight),
        });
      });
    });

    const sfxCues: SceneSfxCue[] = (scene.sfx ?? []).map((e) => ({
      timeSec: Math.max(0, Number(e.time_sec.toFixed(2))),
      type: e.type,
      cue: sanitizePlainText(e.cue),
    }));

    const role: ScriptLine['role'] =
      scene.role === 'hook' ? 'hook' : scene.role === 'cta' ? 'cta' : idx === 1 ? 'problem' : 'solution';

    const templateId: TemplateId =
      scene.role === 'cta'
        ? 'cta-card'
        : scene.visual.layout === 'manual-vs-ai' && !matchedAsset
          ? 'story-alt'
          : scene.visual.layout === 'hook-list' || scene.visual.layout === 'promo-poster'
            ? scene.visual.layout
            : 'story-alt';

    return {
      id: scene.id || `dir-scene-${idx + 1}`,
      role,
      label: sanitizePlainText(scene.title || `Scene ${idx + 1}`),
      refStartSec: Number(scene.start_sec.toFixed(2)),
      refEndSec: Number(scene.end_sec.toFixed(2)),
      onScreenText: lineTexts.join('\n'),
      secondaryText: scene.role === 'cta' ? TECHMAN_BRAND_NAME : '',
      highlightWord: lineHighlights[0] || '',
      lineHighlights,
      wordTimings,
      sfxCues,
      voiceoverText: sanitizePlainText(scene.voiceover_line),
      captionTa: sanitizePlainText(scene.voiceover_line),
      assetId: scene.visual.mode === 'asset' && matchedAsset ? matchedAsset.id : null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Before',
      leftText: lineTexts[0] || '',
      rightHeading: 'With Skill',
      rightText: lineTexts[1] || '',
      counterTarget: null,
      counterSuffix: '',
      animation: 'word-pop',
      templateId,
      invertSurface: Boolean(scene.visual.invert_surface),
    };
  });

  const hookText = lines[0]?.onScreenText.replace(/\n+/g, ' ') || plan.topic;
  const presetId: StylePresetId =
    plan.style.preset_id in STYLE_PRESETS ? plan.style.preset_id : baseProject.stylePreset;

  return {
    ...baseProject,
    name: sanitizePlainText(`Techman — ${plan.topic}`).slice(0, 64),
    topic: sanitizePlainText(plan.topic),
    audience: 'Techman College Tamil students and business owners',
    language: 'ta-en',
    targetDurationSec: Math.max(24, Math.min(35, Math.round(plan.format.duration_sec))),
    ctaKeyword: sanitizeCtaKeyword(plan.caption.cta_keyword),
    stylePreset: presetId,
    selectedHookIndex: 0,
    hookOptions: [hookText, baseProject.hookOptions[1], baseProject.hookOptions[2]],
    lines,
    audio: {
      ...baseProject.audio,
      musicStyle: plan.audio_mix.background_music_style,
      musicVolumeDb: plan.audio_mix.music_volume_db,
      duckAmountDb: plan.audio_mix.duck_under_voice_db,
      sfxEnabled: true,
      sfxVolumeDb: plan.audio_mix.sfx_volume_db,
      voiceNormalized: true,
    },
    captionCover: {
      ...baseProject.captionCover,
      selectedHookIndex: 0,
      hookVariants: [
        sanitizePlainText(plan.caption.hook_line),
        baseProject.captionCover.hookVariants[1],
        baseProject.captionCover.hookVariants[2],
      ],
      valueLines: plan.caption.numbered_points.map((p) => sanitizePlainText(p)),
      numberedValueLines: true,
      commentQuestion: sanitizePlainText(plan.caption.comment_question),
      ctaLine: sanitizePlainText(plan.caption.roadmap_cta_line),
      saveShareLine: sanitizePlainText(plan.caption.save_line),
      sendLine: sanitizePlainText(plan.caption.send_line),
      hashtags: [...plan.caption.hashtags],
      coverHeadline: sanitizePlainText(plan.topic),
      coverSubline: TECHMAN_BRAND_NAME,
      containsRealisticAi: plan.contains_realistic_ai_content,
      aiLabelReminder: plan.ai_label_reminder,
    },
    sceneTransition: plan.style.default_transition,
    topProgressBar: true,
    brandFooterText: TECHMAN_BRAND_NAME,
    safeZoneStyle: 'techman-150-400',
    directorPlanJson: JSON.stringify(plan, null, 2),
    updatedAt: new Date().toISOString(),
  };
}
