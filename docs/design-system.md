# Tarang design system

## Character

Tarang is a premium, contemporary arts-and-technology festival platform: energetic and creative, while still professional. Phase 1C.4A translates the organizer-supplied Season 04 sponsorship brochure into a reusable system: cinematic aubergine marketing surfaces, oversized editorial hierarchy, vivid pink energy, selective cyan signals and warm lavender functional canvases.

Avoid generic Firebase/Bootstrap styling, ornamental festival clichés, excessive neon, gradients, shadows, rounded cards, motion and visual clutter. Functional application workflows remain quieter than expressive public marketing pages.

## Semantic color tokens

Tokens are defined once in `src/index.css` as CSS custom properties and mapped into Tailwind in `tailwind.config.js`.

| Token | Value | Purpose |
| --- | --- | --- |
| `primary` | `#4B0B83` | Purple identity, headings and quiet controls |
| `primary-hover` | `#3A0767` | Hovered purple controls |
| `primary-active` | `#29064B` | Pressed controls and deep campaign anchor |
| `accent` | `#F33672` | Festival pink highlights and large display accents |
| `action` | `#C71B54` | Contrast-safe primary action surface |
| `action-hover` | `#A31244` | Hovered action surface |
| `public-deep` | `#180124` | Cinematic public-page canvas |
| `public-purple` | `#29064B` | Public hero and editorial section surface |
| `festival-cyan` | `#20CBE5` | Selective labels and high-energy markers |
| `lavender` / `background` | `#F8F3FC` | Warm functional canvas |
| `surface` | `#FFFDFC` | Standard readable surface |
| `surface-elevated` | `#FFFFFF` | Elevated panels |
| `text-primary` | `#29064B` | Main functional text |
| `text-secondary` | `#62556F` | Supporting text |
| `text-on-primary` | `#FFFFFF` | Text on purple surfaces |
| `border` | `#E6D9EE` | Dividers and control borders |
| `success` | `#13795F` | Positive/verified states |
| `warning` | `#8A5B00` | Warning text with accessible contrast |
| `error` | `#B42318` | Error and destructive states |
| `info` | `#0F748A` | Informational states |
| `focus-ring` | `#007084` | Keyboard focus indication |

Vivid pink and cyan are not suitable for arbitrary small text. Use the darker semantic action/info colors where contrast requires them, and retain white text only on the darker action surface.

## Edition-aware campaign presentation

Public layout styling is not an edition schema. Edition title, season label, logo, dates and lifecycle state come from Firestore. Do not infer a Season 4 theme from year, edition code or route. A future campaign selector must be an explicit edition configuration decision. Until then, every edition uses the safe shared public treatment and its configured `branding.logoUrl` when available.

The application-wide logo remains behind `TarangLogo`. The repository currently has only the approved Season 3 full artwork, so no neutral compact mark or Season 4 logo has been invented. Organizers should provide approved global full/compact marks and a web-ready Season 4 edition logo before final production launch.

## Photography

The web assets in `public/media/` are optimized individual photographs extracted from the organizer-supplied Season 04 brochure, not screenshots of composed brochure pages. They are presentation assets with responsive cropping, meaningful alternative text, lazy loading for noncritical media and CSS fallbacks. Required organizer follow-up assets are: approved global full/compact logos, explicit rights/credits for published festival photography, responsive image variants if higher-density delivery is required, and approved sponsor logos/content before any partner showcase is enabled.

## Logo and edition assets

The supplied official master is preserved unchanged at `public/brand/tarang-logo-season-3.jpg`. It contains edition-specific Season 3 artwork and is therefore an edition asset, not immutable global branding.

All application usage goes through `src/shared/brand/TarangLogo.tsx` and the configurable asset contract in `src/config/brand.ts`. The component supports full/compact intent and light/dark host surfaces without distorting aspect ratio. No official standalone compact file was supplied; compact mode currently falls back to the complete official artwork. Add a future approved compact mark to the asset configuration instead of cropping, redrawing or typesetting one.

Because the source is a black-on-white JPEG, dark-surface usage preserves it on a neutral white holder instead of applying an inversion filter. Future edition-aware configuration should select the relevant approved full and compact assets.

## Shared primitives

The intentionally small layer in `src/shared/ui` includes `Button`, `TextInput`, `FormField`, `Panel`, `StatusBadge`, `Alert`, `LoadingIndicator` and `PageContainer`. `TarangLogo` lives in `src/shared/brand`. Feature components should compose these rather than clone visual styles, but new abstractions should only be introduced when multiple real consumers exist.

## Typography and composition

- Use a strong heading hierarchy with tight heading tracking and readable body leading.
- Favor one clear focal panel per workflow.
- Use neutral surfaces and borders before adding shadows.
- Reserve vivid pink and cyan for deliberate emphasis; use darker semantic colors for small text when contrast requires it.
- Forms should use explicit labels, concise hints, visible focus rings and clear error regions.

## Motion

Motion is functional and subtle: short fade/rise entrances, small button feedback, a lightweight loading spinner and slow decorative drift. Prefer opacity and transforms. Motion must never delay input and is disabled to near-zero duration under `prefers-reduced-motion: reduce`. Do not add a motion framework without a reviewed need.

## Responsive behavior

- **375px:** auth hero compresses to a brand strip; the form is immediately accessible; controls retain at least 44–48px touch height.
- **768px:** content remains a readable single-column onboarding sequence with broader panels.
- **1024px and above:** auth becomes a two-column cinematic hero and interaction panel.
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

## Global action notifications

Use the application-level ToastProvider for transient action feedback on all roles and breakpoints. Success 3 seconds, information 4 seconds, warning 5 seconds, error 6 seconds; deduplicate identical active messages, allow dismissal, pause on hover/focus, cap at four visible messages and honor reduced motion. The mobile viewport is top-center below the header; desktop/tablet (768px and above) bottom-right; both respect safe areas and avoid layout shifts. Use existing semantic tokens. Toasts are scoped to the authenticated identity and accessible through status/alert roles. Never replace field-level errors, access/lifecycle restrictions, checkout deadlines, interrupted-operation recovery guidance or persistent business states with transient messages.

## Participant festival workspace refresh
Use the existing approved Tarang stage, ensemble and Kathakali images as decorative atmospheric header photography, with an edition-neutral dark overlay for readable text. Do not reuse artwork as a literal portrait of a specific competition. A compact edition-scoped navigation row with Dashboard, Explore, My entries and Fees uses text labels, active-page semantics and 48px touch targets. The participant dashboard shows the festival pass, active entries and solo/group/confirmed overview together before any fees; actions and confirmed schedules follow, with payment details last. Entry lists use ticket-style dividers, restrained discipline colors and existing discipline marks. Forms and primary actions expand to the available mobile width; retain normal status and field feedback. Remove decorative left/right arrows from action and navigation labels across roles; leave meaningful disclosure chevrons and before/after diff notation in place. Verify at 375, 768, 1024 and 1440 pixels, including long company/event names and reduced motion. No new logo, photography or campaign-specific assumptions.

### Admin mobile workspace

Admin uses its own compact header and three visible primary destinations, with a single edition-context navigation for settings, events, registrations, company requests and company accounts. On narrow viewports, directory tables render as labeled record cards with the same underlying rows/actions; desktop retains table layout. Keep row actions touch-friendly and avoid duplicate page-level navigation. Registration details expand alongside their record; optional filters and advanced configuration use disclosures.

### Responsive desktop workspaces

Public editorial pages retain their standard reading measure. Admin, participant journeys and company workspaces use a fluid maximum 100rem container and the same mobile gutters. Admin uses a sticky 14rem navigation rail at 1280px+, grouping edition navigation with the primary navigation. Below that width, both navs remain in flow. Admin tables switch to the existing labeled mobile rows at an actual content width of 51rem or less, not viewport width. Desktop directories retain the same table and actions. Participant dashboard keeps entries before actions/schedule and fees last; wide layouts use columns for entries and secondary sections. Fee-review and HR workspace screens use desktop multi-column layouts where useful, with mobile DOM reading order preserved. No new campaign assets or role/data logic.

### Compact edition-first admin navigation

The three primary destinations are Overview, Editions and Companies (Company Master). Registrations appears only in edition context alongside Settings, Events, Company requests and Company accounts. Mobile primary navigation fits one three-column row; the compact branded header groups portal switching and sign-out in an Account disclosure. The edition list prioritizes its heading, Create edition action and records; mobile edition rows omit the redundant Edition label and place Open edition beside visibility. Preserve 44px touch targets and the supplied brand artwork.

### Participant fee and account presentation
Use compact itemized rows with stable right-aligned amounts, single total below entries, IST dates, and a secondary withdraw action opening a native modal with named event and safe cancel. Use a fixed mobile edition navigation with safe-area clearance and inline desktop navigation. The account menu owns profile display and sign out; do not expand the welcome banner or imply a new profile update capability. Keep current semantic festival tokens.

### Public homepage programme
Place the event showcase immediately after the hero, linked from its Explore events CTA. Use the existing semantic discipline marks, subtle category colour, clear event titles, entry type and fee, and responsive grid with compact filters. Display only published data; never fabricate competition photos or event descriptions. Keep existing organizer-approved photographs in the surrounding festival story.

For the internal preview, the programme selector labels test editions, and Home/catalogue/detail show a clear testing-only notice; do not promote them as official featured editions.

Public event discovery now uses a compact homepage introduction and direct Explore Events CTA in hero/navigation. Avoid duplicate event cards on Home. Reuse the existing event grid, search and filters within a dedicated responsive public explorer; show one View details action per guest card and omit registration controls. Preserve test labels and member-only navigation.

### Homepage event highlights
Use a compact dark festival panel with three photographic category links (Dance, Music, Fine Arts) and one Explore all events action. Reuse the approved ambient festival photographs; artwork is illustrative, not evidence of a particular competition. Keep category names visible at mobile widths, and avoid returning individual event cards to Home.

### Compact dark homepage
Home uses the existing approved hero photograph, a shorter headline and one primary Explore Events action with an account-aware secondary action. The entire homepage uses the deep aubergine surface; test and featured edition summaries use tinted panels only when data exists. Category links use existing abstract discipline marks rather than mislabeling stage photographs. Gallery images are arranged as one wide and two small tiles on mobile, three tiles on desktop. Empty archive and unconfigured sponsor placeholders are omitted; the edition directory remains reachable. Header is compact on Home and the shared footer is concise and account-aware. The supplied Season 3 master logo is unchanged pending an approved global asset.
