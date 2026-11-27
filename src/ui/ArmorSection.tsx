import type { Settings } from "./settings";
import { Section, Row } from "./controls";

const ARMOR_OPTIONS: { value: string; label: string }[] = [
  { value: "none", label: "None" },
  { value: "leather", label: "Leather" },
  { value: "iron", label: "Iron" },
  { value: "gold", label: "Gold" },
  { value: "diamond", label: "Diamond" },
  { value: "netherite", label: "Netherite" },
  { value: "chainmail", label: "Chainmail" },
];

const HELMET_OPTIONS = [
  ...ARMOR_OPTIONS,
  { value: "pumpkin", label: "Pumpkin" },
  { value: "dragon", label: "Dragon head" },
];

export function ArmorSection({
  settings,
  patch,
}: {
  settings: Settings;
  patch: (patch: Partial<Settings>) => void;
}) {
  const setSlot = (slot: keyof Settings["armor"], value: string) => {
    patch({ armor: { ...settings.armor, [slot]: value as Settings["armor"][typeof slot] } });
  };

  return (
    <Section title="Armor">
      <Row label="Helmet">
        <select
          value={settings.armor.helmet}
          onChange={(e) => setSlot("helmet", e.target.value)}
        >
          {HELMET_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Chestplate">
        <select
          value={settings.armor.chestplate}
          onChange={(e) => setSlot("chestplate", e.target.value)}
        >
          {ARMOR_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Leggings">
        <select
          value={settings.armor.leggings}
          onChange={(e) => setSlot("leggings", e.target.value)}
        >
          {ARMOR_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Boots">
        <select
          value={settings.armor.boots}
          onChange={(e) => setSlot("boots", e.target.value)}
        >
          {ARMOR_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Set all">
        <select
          defaultValue=""
          onChange={(e) => {
            const v = e.target.value as Settings["armor"]["helmet"];
            if (!v) return;
            patch({
              armor: {
                helmet: v,
                chestplate: v,
                leggings: v,
                boots: v,
              },
            });
            e.target.value = "";
          }}
        >
          <option value="">Apply to all…</option>
          <option value="none">None</option>
          {ARMOR_OPTIONS.filter((o) => o.value !== "none").map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Leather color">
        <input
          type="color"
          value={settings.leatherColor}
          onChange={(e) => patch({ leatherColor: e.target.value })}
          aria-label="Leather armor colour"
        />
      </Row>
    </Section>
  );
}