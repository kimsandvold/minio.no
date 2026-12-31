import type { DesignConfig, ProductTemplate } from './types'

/**
 * Komplett config for et lagret, delt eller kjøpt design. Felt som mangler får
 * templatens standard – men `eldreConfig` går foran, så et design som ble lagret
 * før templaten endret utseende tegnes som før.
 */
export function lagretConfig(template: ProductTemplate, config: Partial<DesignConfig> | undefined): DesignConfig {
  return { ...template.defaultConfig, ...template.eldreConfig, ...config } as DesignConfig
}
