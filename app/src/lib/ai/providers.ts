/**
 * What the agent setup screen offers. The ids and default models are the ones
 * the Vio server already understands: change the labels freely, not the ids.
 */
export interface Option {
  value: string;
  label: string;
}
export interface OptionGroup {
  label: string;
  options: Option[];
}

export const PROVIDER_GROUPS: OptionGroup[] = [
  {
    label: "Cloud models",
    options: [
      { value: "openai", label: "OpenAI" },
      { value: "anthropic", label: "Anthropic (Claude)" },
      { value: "google", label: "Google Gemini" },
      { value: "deepseek", label: "DeepSeek" },
      { value: "mistral", label: "Mistral AI" },
      { value: "xai", label: "xAI (Grok)" },
      { value: "cohere", label: "Cohere" },
      { value: "ai21", label: "AI21 Labs" },
    ],
  },
  {
    label: "Fast inference",
    options: [
      { value: "groq", label: "Groq" },
      { value: "cerebras", label: "Cerebras" },
      { value: "sambanova", label: "SambaNova" },
      { value: "together", label: "Together AI" },
      { value: "fireworks", label: "Fireworks AI" },
    ],
  },
  {
    label: "Aggregators and search",
    options: [
      { value: "openrouter", label: "OpenRouter" },
      { value: "perplexity", label: "Perplexity" },
    ],
  },
  {
    label: "Your own server",
    options: [
      { value: "ollama", label: "Ollama" },
      { value: "custom", label: "Custom (OpenAI-compatible)" },
    ],
  },
];

/** Model filled in when a provider is chosen. */
export const DEFAULT_MODEL: Record<string, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-20241022",
  google: "gemini-1.5-flash",
  groq: "llama-3.3-70b-versatile",
  deepseek: "deepseek-chat",
  mistral: "mistral-small-latest",
  xai: "grok-2-latest",
  together: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
  openrouter: "meta-llama/llama-3.3-70b-instruct",
  perplexity: "sonar",
  cohere: "command-r-plus-08-2024",
  fireworks: "accounts/fireworks/models/llama-v3p3-70b-instruct",
  cerebras: "llama3.3-70b",
  sambanova: "Meta-Llama-3.3-70B-Instruct",
  ai21: "jamba-1.5-mini",
  ollama: "llama3.2",
  custom: "custom-model",
};

/** Address used when none is typed. */
export const DEFAULT_BASE_URL: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  google: "https://generativelanguage.googleapis.com/v1beta/models",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  together: "https://api.together.xyz/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  perplexity: "https://api.perplexity.ai/chat/completions",
  cohere: "https://api.cohere.com/compatibility/v1/chat/completions",
  fireworks: "https://api.fireworks.ai/inference/v1/chat/completions",
  cerebras: "https://api.cerebras.ai/v1/chat/completions",
  sambanova: "https://api.sambanova.ai/v1/chat/completions",
  ai21: "https://api.ai21.com/studio/v1/chat/completions",
  ollama: "http://localhost:11434/v1/chat/completions",
  custom: "http://localhost:1234/v1/chat/completions",
};

/** Shape of a key, shown as the placeholder. */
export const KEY_PLACEHOLDER: Record<string, string> = {
  openai: "sk-...",
  anthropic: "sk-ant-...",
  google: "AIzaSy...",
  groq: "gsk_...",
  deepseek: "sk-...",
  mistral: "...",
  xai: "xai-...",
  together: "...",
  openrouter: "sk-or-...",
  perplexity: "pplx-...",
  cohere: "...",
  fireworks: "...",
  cerebras: "csk-...",
  sambanova: "...",
  ai21: "...",
  ollama: "Leave blank if your server has no key",
  custom: "Leave blank if your server has no key",
};

/** Shown until the provider returns its own list. */
export const PRESET_MODELS: Record<string, string[]> = {
  openai: ["gpt-4o-mini", "gpt-4o", "o3-mini", "gpt-4-turbo"],
  anthropic: [
    "claude-3-5-haiku-20241022",
    "claude-3-5-sonnet-20241022",
    "claude-3-opus-20240229",
  ],
  google: ["gemini-1.5-flash", "gemini-1.5-pro", "gemini-1.5-flash-8b"],
  groq: [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "mixtral-8x7b-32768",
  ],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
  mistral: ["mistral-small-latest", "mistral-large-latest", "codestral-latest"],
  xai: ["grok-2-latest", "grok-beta"],
  together: [
    "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
    "Qwen/Qwen2.5-72B-Instruct-Turbo",
  ],
  openrouter: [
    "meta-llama/llama-3.3-70b-instruct",
    "anthropic/claude-3.5-sonnet",
    "openai/gpt-4o",
    "deepseek/deepseek-chat",
  ],
  perplexity: ["sonar", "sonar-pro"],
  cohere: ["command-r-plus-08-2024", "command-r-08-2024"],
  fireworks: [
    "accounts/fireworks/models/llama-v3p3-70b-instruct",
    "accounts/fireworks/models/deepseek-r1",
  ],
  cerebras: ["llama3.3-70b", "llama3.1-8b"],
  sambanova: ["Meta-Llama-3.3-70B-Instruct", "Qwen2.5-72B-Instruct"],
  ai21: ["jamba-1.5-mini", "jamba-1.5-large"],
  ollama: ["llama3.2", "llama3.1", "deepseek-r1", "mistral", "qwen2.5", "phi3"],
  custom: ["custom-model"],
};

export const PERSONAS = [
  {
    value: "human_empathetic",
    label: "Warm and natural",
    hint: "A caring teammate who writes the way people talk.",
  },
  {
    value: "formal_support",
    label: "Formal support",
    hint: "Polite and structured, with business etiquette.",
  },
  {
    value: "casual_friendly",
    label: "Casual and friendly",
    hint: "Relaxed WhatsApp chat with a welcoming tone.",
  },
  {
    value: "sales_consultative",
    label: "Sales and booking",
    hint: "Helps people towards an appointment, demo or order.",
  },
  {
    value: "concise_direct",
    label: "Short and direct",
    hint: "Answers in one or two sentences.",
  },
  {
    value: "custom",
    label: "Your own",
    hint: "Write the tone and rules yourself.",
  },
];

export const LATENCY_MODES = [
  {
    value: "instant",
    label: "Right away",
    hint: "Sent as soon as the reply is ready.",
  },
  {
    value: "natural_human",
    label: "3 to 7 seconds",
    hint: "A short pause, as if someone read the message first.",
  },
  {
    value: "simulated_typing",
    label: "Typing speed",
    hint: "Longer replies take longer, from 3 to 15 seconds.",
  },
  {
    value: "custom",
    label: "Fixed delay",
    hint: "Wait a set number of seconds.",
  },
];

export const LANGUAGE_MODES: Option[] = [
  { value: "match_customer", label: "Match the customer's language" },
  { value: "hinglish", label: "Hinglish (Hindi and English)" },
  { value: "english", label: "English" },
  { value: "spanish", label: "Spanish (Español)" },
  { value: "arabic", label: "Arabic (العربية)" },
  { value: "hindi", label: "Hindi (हिंदी)" },
];

export const RESPONSE_LENGTHS: Option[] = [
  { value: "compact", label: "Short (1 to 2 sentences)" },
  { value: "balanced", label: "Balanced (2 to 3 sentences)" },
  { value: "detailed", label: "Detailed" },
];

export const EMOJI_STYLES: Option[] = [
  { value: "natural", label: "Some (1 to 2 per message)" },
  { value: "expressive", label: "More (2 to 3 per message)" },
  { value: "minimal", label: "At most one" },
  { value: "none", label: "None" },
];

export const TEMPERATURES = [
  { value: 0.2, label: "Precise" },
  { value: 0.7, label: "Balanced" },
  { value: 0.9, label: "Creative" },
];
