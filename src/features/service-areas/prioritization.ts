type PrioritizableZone = {
  is_citywide: boolean;
};

/**
 * Specific reviewed operating zones must be evaluated before the citywide
 * fallback, regardless of an administrator's display priority setting.
 */
export function prioritizeServiceZones<T extends PrioritizableZone>(zones: T[]) {
  return [...zones].sort((left, right) => Number(left.is_citywide) - Number(right.is_citywide));
}
