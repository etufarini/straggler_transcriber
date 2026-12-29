/*
 * AppearanceSelect.tsx
 * Keep the system menu keyboard accessible while showing the current mode as an icon.
 */
import Icon from './Icon';

// The pre-paint script owns the theme across React renders.
export default function AppearanceSelect() {
  return (
    <label className="appearance" title="Appearance">
      <Icon name="system" />
      <Icon name="light" />
      <Icon name="dark" />
      <select
        id="appearance"
        aria-label="Appearance"
        defaultValue={document.documentElement.dataset.appearance}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </select>
    </label>
  );
}
