# Tarang design system

## Character

Tarang is a premium, contemporary arts-and-technology festival platform: energetic and creative, while still professional. Interfaces use strong typography, generous whitespace, restrained depth, clean neutral surfaces and controlled blue compositions. Yellow is a deliberate highlight, not a dominant surface.

Avoid generic Firebase/Bootstrap styling, ornamental festival clichés, excessive gradients, shadows, rounded cards, motion and visual clutter.

## Semantic color tokens

Tokens are defined once in `src/index.css` as CSS custom properties and mapped into Tailwind in `tailwind.config.js`.

| Token | Value | Purpose |
| --- | --- | --- |
| `primary` | `#08519C` | Tarang Blue; primary identity and actions |
| `primary-hover` | `#064681` | Hovered primary controls |
| `primary-active` | `#043866` | Pressed primary controls |
| `accent` | `#FFCE1B` | Highlights, markers and controlled emphasis |
| `background` | `#F4F7FA` | Application canvas |
| `surface` | `#FFFFFF` | Standard readable surface |
| `surface-elevated` | `#FBFDFF` | Elevated panels |
| `text-primary` | `#102235` | Main text |
| `text-secondary` | `#526478` | Supporting text |
| `text-on-primary` | `#FFFFFF` | Text on Tarang Blue |
| `border` | `#D5E0E9` | Dividers and control borders |
| `success` | `#13795F` | Positive/verified states |
| `warning` | `#8A5B00` | Warning text with accessible contrast |
| `error` | `#B42318` | Error and destructive states |
| `info` | `#1769AA` | Informational states |
| `focus-ring` | `#2F80C9` | Keyboard focus indication |

Do not use Tarang Yellow for small text on white. Prefer dark warning text with a pale yellow treatment.

## Logo and edition assets

The supplied official master is preserved unchanged at `public/brand/tarang-logo-season-3.jpg`. It contains edition-specific Season 3 artwork and is therefore a current-edition asset, not immutable global branding.

All application usage goes through `src/shared/brand/TarangLogo.tsx` and the configurable asset contract in `src/config/brand.ts`. The component supports full/compact intent and light/dark host surfaces without distorting aspect ratio. No official standalone compact file was supplied; compact mode currently falls back to the complete official artwork. Add a future approved compact mark to the asset configuration instead of cropping, redrawing or typesetting one.

Because the source is a black-on-white JPEG, dark-surface usage preserves it on a neutral white holder instead of applying an inversion filter. Future edition-aware configuration should select the relevant approved full and compact assets.

## Shared primitives

The intentionally small layer in `src/shared/ui` includes `Button`, `TextInput`, `FormField`, `Panel`, `StatusBadge`, `Alert`, `LoadingIndicator` and `PageContainer`. `TarangLogo` lives in `src/shared/brand`. Feature components should compose these rather than clone visual styles, but new abstractions should only be introduced when multiple real consumers exist.

## Typography and composition

- Use a strong heading hierarchy with tight heading tracking and readable body leading.
- Favor one clear focal panel per workflow.
- Use neutral surfaces and borders before adding shadows.
- Reserve yellow for small lines, dots and meaningful highlights.
- Forms should use explicit labels, concise hints, visible focus rings and clear error regions.

## Motion

Motion is functional and subtle: short fade/rise entrances, small button feedback, a lightweight loading spinner and slow decorative drift. Prefer opacity and transforms. Motion must never delay input and is disabled to near-zero duration under `prefers-reduced-motion: reduce`. Do not add a motion framework without a reviewed need.

## Responsive behavior

- **375px:** auth hero compresses to a brand strip; the form is immediately accessible; controls retain at least 44–48px touch height.
- **768px:** content remains a readable single-column onboarding sequence with broader panels.
- **1024px and above:** auth becomes a two-column blue hero and interaction panel.
- **1440px:** content remains width-constrained and whitespace grows instead of controls stretching indefinitely.

Never allow horizontal overflow, clipped logos, clipped forms or inaccessible OTP controls. Test the four reference widths whenever shared layout changes.

## Role-specific experience

- **Participant:** rich, welcoming and engaging festival experience.
- **Company Portal:** premium professional/business experience.
- **Admin:** information-dense, structured and polished.
- **Volunteer:** fast, touch-friendly and operational.
- **Judge/Coordinator:** minimal distraction and task-focused.
- **Public website:** the most expressive surface, suitable for festival imagery, storytelling and richer—but still accessible—motion.

All roles share the same tokens, typography, primitives, focus behavior and official brand-asset rules.
