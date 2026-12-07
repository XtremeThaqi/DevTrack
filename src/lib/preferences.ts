export type Preferences = {
  density: "compact" | "comfortable";
  reduce_motion: boolean;
  time_zone: string;
};

// The loaded user_preferences row also carries user_id and timestamps. The API
// rejects unknown fields, so a save must send only the editable settings.
export function toPreferencesUpdate(preferences: Preferences): Preferences {
  return {
    density: preferences.density,
    reduce_motion: preferences.reduce_motion,
    time_zone: preferences.time_zone,
  };
}
