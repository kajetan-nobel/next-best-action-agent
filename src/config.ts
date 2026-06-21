export const DEFAULT_MODEL = "llama3.2";
export const DEFAULT_TEMPERATURE = 0.7;

export type ConfigOptions = {
  count: number;
  json: boolean;
  debug: boolean;
  model: string;
  temperature: number;
};

export class Config {
  count: number;
  json: boolean;
  debug: boolean;
  model: string;
  temperature: number;

  constructor(options: ConfigOptions) {
    this.count = options.count;
    this.json = options.json;
    this.debug = options.debug;
    this.model = options.model;
    this.temperature = options.temperature;
  }
}

let config: Config | undefined;

export function setConfig(next: Config): void {
  config = next;
}

export function getConfig(): Config;
export function getConfig<K extends keyof ConfigOptions>(
  key: K,
  defaultValue: ConfigOptions[K],
): ConfigOptions[K];
export function getConfig<K extends keyof ConfigOptions>(
  key?: K,
  defaultValue?: ConfigOptions[K],
): Config | ConfigOptions[K] {
  if (key === undefined) {
    if (config === undefined) {
      throw new Error("Config not initialized");
    }
    return config;
  }

  if (config === undefined) {
    return defaultValue!;
  }

  return config[key];
}
