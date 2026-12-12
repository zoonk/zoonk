// Scalar's default theme is below AA contrast (https://github.com/scalar/scalar/issues/11512).
const MIN_CONTRAST_COLORS = `
:root .light-mode {
  --scalar-color-2: #5e5e5e;
  --scalar-color-3: #6b6b6b;
  --scalar-color-accent: #0072c6;
  --scalar-color-blue: #006bb0;
  --scalar-color-green: #04754f;
  --scalar-color-orange: #b35400;
  --scalar-color-red: #c40005;
  --scalar-color-yellow: #8a6a00;
}

:root .dark-mode {
  --scalar-color-3: #949494;
  --scalar-color-red: #ff6b66;
}
`;

// Scalar adds its own scoped styles after ours, so the sizes below need !important to win.
const TAP_TARGETS = `
:root {
  --zoonk-target: 36px;
}

@media (pointer: coarse) {
  :root {
    --zoonk-target: 44px;
  }
}

.endpoint,
.scalar-sidebar-button,
[data-scalar-sidebar-actions] button,
.client-libraries,
.show-more,
.download-button,
.parameter-item-trigger,
.tab,
[role="option"],
.agent-button-container,
.open-api-client-button,
a[href*="utm_source=powered-by"] {
  min-height: var(--zoonk-target) !important;
}

.endpoint,
.scalar-sidebar-button,
.open-api-client-button,
a[href*="utm_source=powered-by"] {
  display: flex !important;
  align-items: center !important;
}

.client-libraries,
.tab,
.agent-button-container {
  min-width: var(--zoonk-target) !important;
}

.ask-agent-scalar-input {
  min-width: 100% !important;
  min-height: 100% !important;
}

.scalar-reference-intro-server .overflow-x-auto {
  white-space: normal;
  overflow-wrap: anywhere;
}

.group\\/group-button > button {
  top: calc(var(--zoonk-target) / 2) !important;
}

.scalar-icon-button,
.show-api-client-button,
.security-requirement-badge,
[data-testid="client-picker"],
.property-pattern > button,
.copy-link-trailing,
.group\\/toggle,
.group\\/combobox-button {
  position: relative;
}

.scalar-icon-button,
.show-api-client-button,
.security-requirement-badge,
[data-testid="client-picker"],
.property-pattern > button,
.copy-link-trailing,
.composition-selector,
.group\\/toggle,
.group\\/combobox-button,
.group\\/group-button > button,
.anchor-copy-button,
.scalar-code-copy {
  &::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(100%, var(--zoonk-target));
    height: max(100%, var(--zoonk-target));
    translate: -50% -50%;
  }
}
`;

export const REFERENCE_CSS = `${MIN_CONTRAST_COLORS}${TAP_TARGETS}`;
